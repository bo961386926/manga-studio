import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { ensureMigrated, resetIdentityTables, insertUser, pool } from './helpers.js';
import { withUserContext } from '../db.js';
import { grantVip } from '../auth/entitlements.js';
import { invokeSync, createAsyncJob, findJob, findVideoJobByKey, pollJob, cancelJob, storeTextResult, IdempotencyConflictError } from '../model-gateway/gateway.js';
import { uploadMedia } from '../model-gateway/media.js';

let tmpDir;
let userId;
let model;
let provider;

test.before(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'invocation-test-'));
  process.env.MEDIA_STORAGE_DIR = tmpDir;
  await ensureMigrated();
  await resetIdentityTables();
  userId = await insertUser({ email: 'inv@example.com' });
  await pool.query(
    `UPDATE users SET status = 'active', email_verified_at = NOW() WHERE id = $1`,
    [userId]
  );
  await grantVip({ userId });

  provider = { id: crypto.randomUUID(), scope: 'shared', owner_user_id: null, base_url: 'https://mock.example', auth_type: 'none' };
  model = {
    id: crypto.randomUUID(),
    api_model: 'm1',
    capability: 'chat',
    adapter_kind: 'legacy',
    protocol_preset: 'openai-chat',
    endpoint_path: '/v1/chat/completions',
    access_level: 'verified',
    enabled: true,
    deleted_at: null,
    protocol_config: {},
    timeout_ms: 5000,
  };
  await withUserContext({ userId, isAdmin: true }, async (client) => {
    await client.query(
      `INSERT INTO model_providers (id, owner_user_id, scope, name, base_url, auth_type)
       VALUES ($1, NULL, 'shared', 'Mock', 'https://mock.example', 'none')`,
      [provider.id]
    );
    await client.query(
      `INSERT INTO models (id, provider_id, name, api_model, capability, adapter_kind, protocol_preset, endpoint_path, access_level)
       VALUES ($1, $2, 'M', 'm1', 'chat', 'legacy', 'openai-chat', '/v1/chat/completions', 'verified')`,
      [model.id, provider.id]
    );
  });
});

test.after(async () => {
  await fs.rm(tmpDir, { recursive: true, force: true });
  await pool.end();
});

const chatUploadResult = async ({ client, invocationId, upstreamResult }) => {
  await storeTextResult(client, { invocationId, text: upstreamResult.content });
  return { schemaVersion: 1, kind: 'chat', content: upstreamResult.content, responseFormat: 'text' };
};

test('same user/key/hash returns prior sync result without a second upstream call', async () => {
  let upstreamCalls = 0;
  const deps = {
    fetchUpstream: async () => {
      upstreamCalls += 1;
      return { content: 'hello-world' };
    },
  };
  const base = {
    userId, isAdmin: false, model, provider,
    operation: 'chat', idempotencyKey: 'k-same-1',
    payload: { prompt: 'hi' },
    buildRequest: () => ({}),
    parseResponse: () => 'hello-world',
    uploadResult: chatUploadResult,
    deps,
  };
  const first = await invokeSync(base);
  assert.equal(first.content, 'hello-world');
  const second = await invokeSync(base);
  assert.deepEqual(second, first);
  assert.equal(upstreamCalls, 1, 'second call must reuse the stored result');
  assert.equal(await findVideoJobByKey({ userId, idempotencyKey: 'k-same-1' }), null, 'chat invocations are not video jobs');
});

test('same key with different request hash is rejected', async () => {
  const deps = { fetchUpstream: async () => ({ content: 'x' }) };
  const base = {
    userId, isAdmin: false, model, provider,
    operation: 'chat', idempotencyKey: 'k-conflict-1',
    payload: { prompt: 'one' },
    buildRequest: () => ({}),
    parseResponse: () => 'x',
    uploadResult: chatUploadResult,
    deps,
  };
  await invokeSync(base);
  await assert.rejects(
    invokeSync({ ...base, payload: { prompt: 'two' } }),
    (e) => e instanceof IdempotencyConflictError
  );
});

test('async job lifecycle: submit, poll to success, and cancel is idempotent', async () => {
  let createCalls = 0;
  let statusCalls = 0;
  const deps = {
    fetchUpstream: async () => {
      createCalls += 1;
      return { taskId: 'task-1' };
    },
    parseCreateResponse: ({ body }) => ({ taskId: body.id }),
    fetchJobStatus: async () => {
      statusCalls += 1;
      return { state: 'success', resourceId: 'res-1' };
    },
    downloadJobResult: async () => ({
      buffer: Buffer.from('video-bytes'),
      contentType: 'video/mp4',
    }),
  };

  const created = await createAsyncJob({
    userId, isAdmin: false, model: { ...model, capability: 'video', protocol_preset: 'openai-video-async' },
    provider, idempotencyKey: 'k-job-1',
    payload: { prompt: 'make a video', aspectRatio: '16:9', duration: 8 },
    buildRequest: () => ({}),
    deps,
  });
  assert.equal(created.kind, 'job');
  assert.equal(created.status, 'queued');
  assert.equal(createCalls, 1);

  const recovered = await findVideoJobByKey({ userId, idempotencyKey: 'k-job-1' });
  assert.equal(recovered?.id, created.jobId);
  const stranger = await insertUser({ email: 'job-stranger@example.com' });
  assert.equal(await findVideoJobByKey({ userId: stranger, idempotencyKey: 'k-job-1' }), null);

  // Reuse of the same key returns the same job without a new upstream create.
  const again = await createAsyncJob({
    userId, isAdmin: false, model: { ...model, capability: 'video', protocol_preset: 'openai-video-async' },
    provider, idempotencyKey: 'k-job-1',
    payload: { prompt: 'make a video', aspectRatio: '16:9', duration: 8 },
    buildRequest: () => ({}),
    deps,
  });
  assert.equal(again.jobId, created.jobId);
  assert.equal(createCalls, 1);

  const job = await findJob({ userId, isAdmin: false, jobId: created.jobId });
  const done = await pollJob({ userId, isAdmin: false, job, deps });
  assert.equal(done.status, 'succeeded');
  assert.equal(statusCalls, 1);

  // Cancelling a succeeded job is a no-op (idempotent).
  const cancel = await cancelJob({ userId, isAdmin: false, jobId: created.jobId });
  assert.equal(cancel.status, 'succeeded');
});

test('unknown job id returns null (404 semantics, no IDOR leak)', async () => {
  const missing = await findJob({ userId, isAdmin: false, jobId: crypto.randomUUID() });
  assert.equal(missing, null);
});

test('media result is stored as an asset for sync image calls', async () => {
  const deps = { fetchUpstream: async () => ({ base64: Buffer.from('img').toString('base64') }) };
  const result = await invokeSync({
    userId, isAdmin: false, model: { ...model, capability: 'image' },
    provider, operation: 'image', idempotencyKey: 'k-img-1',
    payload: { prompt: 'p', aspectRatio: '16:9' },
    buildRequest: () => ({}),
    parseResponse: ({ body }) => body,
    uploadResult: async ({ client, userId: u, invocationId, upstreamResult }) => {
      const buffer = Buffer.from(upstreamResult.base64, 'base64');
      const record = await uploadMedia({ userId: u, buffer, contentType: 'image/png', checksumSha256: 'a'.repeat(64) });
      await client.query(
        `UPDATE model_invocations SET result_media_asset_id = $2, status = 'succeeded', updated_at = NOW() WHERE id = $1`,
        [invocationId, record.id]
      );
      return { schemaVersion: 1, kind: 'asset', assetId: record.id, contentType: record.content_type, sizeBytes: Number(record.size_bytes) };
    },
    deps,
  });
  assert.equal(result.kind, 'asset');
  assert.ok(result.assetId);
});


test('a late poll cannot undo cancellation or refund a completed job', async () => {
 const created=await createAsyncJob({userId,isAdmin:false,model,provider,idempotencyKey:`cancel-race-${crypto.randomUUID()}`,payload:{prompt:'p'},deps:{fetchUpstream:async()=>({taskId:'task'})}});
 const snapshot=await findJob({userId,isAdmin:false,jobId:created.jobId});
 let release; const gate=new Promise(r=>release=r);let started;const began=new Promise(r=>started=r);
 const polling=pollJob({userId,isAdmin:false,job:snapshot,deps:{fetchJobStatus:async()=>{started();await gate;return {state:'waiting'}}}});
 await began;await cancelJob({userId,isAdmin:false,jobId:created.jobId});release();await polling;
 const final=await findJob({userId,isAdmin:false,jobId:created.jobId});
 assert.ok(['cancel_requested','cancelled'].includes(final.status),`unexpected status: ${final.status}`);
});


test('a late upstream failure cannot overwrite a successful video or refund it', async () => {
 const created=await createAsyncJob({userId,isAdmin:false,model,provider,idempotencyKey:`late-failure-${crypto.randomUUID()}`,payload:{prompt:'p'},deps:{fetchUpstream:async()=>({taskId:'task'})}});
 const snapshot=await findJob({userId,isAdmin:false,jobId:created.jobId});
 let release,started;const gate=new Promise(r=>release=r),began=new Promise(r=>started=r);
 const delayed=pollJob({userId,isAdmin:false,job:snapshot,deps:{fetchJobStatus:async()=>{started();await gate;return {state:'failure',error:'late'}}}});
 await began;
 await pollJob({userId,isAdmin:false,job:snapshot,deps:{fetchJobStatus:async()=>({state:'success',resourceId:'ok'}),downloadJobResult:async()=>({buffer:Buffer.from('video'),contentType:'video/mp4'})}});
 release();await delayed;
 const final=await findJob({userId,isAdmin:false,jobId:created.jobId});
 assert.equal(final.status,'succeeded');
 const {rows}=await pool.query('SELECT delta FROM credit_ledger WHERE user_id=$1 AND idempotency_key=$2',[userId,`refund:${final.invocation_id}`]);
 assert.equal(rows.length,0);
});


test('a completed download cannot overwrite a cancelled job', async () => {
 const created=await createAsyncJob({userId,isAdmin:false,model,provider,idempotencyKey:`late-success-${crypto.randomUUID()}`,payload:{prompt:'p'},deps:{fetchUpstream:async()=>({taskId:'task'})}});
 const snapshot=await findJob({userId,isAdmin:false,jobId:created.jobId});
 let release,started;const gate=new Promise(r=>release=r),began=new Promise(r=>started=r);
 const delayed=pollJob({userId,isAdmin:false,job:snapshot,deps:{fetchJobStatus:async()=>({state:'success',resourceId:'asset'}),downloadJobResult:async()=>{started();await gate;return {buffer:Buffer.from('video'),contentType:'video/mp4'}}}});
 await began;await cancelJob({userId,isAdmin:false,jobId:created.jobId});release();await delayed;
 const final=await findJob({userId,isAdmin:false,jobId:created.jobId});
 assert.ok(['cancel_requested','cancelled'].includes(final.status),`unexpected status: ${final.status}`);
 assert.equal(final.result_media_asset_id,null);
});


test('cancellation cannot refund a job that completed while cancellation waited', async () => {
 const created=await createAsyncJob({userId,isAdmin:false,model,provider,idempotencyKey:`cancel-late-${crypto.randomUUID()}`,payload:{prompt:'p'},deps:{fetchUpstream:async()=>({taskId:'task'})}});
 const snapshot=await findJob({userId,isAdmin:false,jobId:created.jobId});
 const lock=await pool.connect();await lock.query('BEGIN');await lock.query('SELECT id FROM model_jobs WHERE id=$1 FOR UPDATE',[created.jobId]);
 let downloaded;const ready=new Promise(r=>downloaded=r);
 const success=pollJob({userId,isAdmin:false,job:snapshot,deps:{fetchJobStatus:async()=>({state:'success',resourceId:'asset'}),downloadJobResult:async()=>{downloaded();return {buffer:Buffer.from('video'),contentType:'video/mp4'}}}});
 await ready;await new Promise(r=>setTimeout(r,50));
 const cancelled=cancelJob({userId,isAdmin:false,jobId:created.jobId});await new Promise(r=>setTimeout(r,50));
 await lock.query('COMMIT');lock.release();await Promise.all([success,cancelled]);
 const final=await findJob({userId,isAdmin:false,jobId:created.jobId});assert.equal(final.status,'succeeded');
 const {rows}=await pool.query('SELECT delta FROM credit_ledger WHERE user_id=$1 AND idempotency_key=$2',[userId,`refund:${final.invocation_id}`]);assert.equal(rows.length,0);
});

test('local expiry does not imply upstream failure or refund while provider is still running', async () => {
 const created=await createAsyncJob({userId,isAdmin:false,model,provider,idempotencyKey:`expired-waiting-${crypto.randomUUID()}`,payload:{prompt:'p'},deps:{fetchUpstream:async()=>({taskId:'task'})}});
 await pool.query("UPDATE model_jobs SET expires_at=NOW()-interval '1 minute' WHERE id=$1",[created.jobId]);
 const snapshot=await findJob({userId,isAdmin:false,jobId:created.jobId});
 let polls=0;
 const result=await pollJob({userId,isAdmin:false,job:snapshot,deps:{fetchJobStatus:async()=>{polls++;return {state:'waiting'}}}});
 assert.equal(polls,1);
 assert.equal(result.status,'polling');
 const {rows}=await pool.query('SELECT id FROM credit_ledger WHERE user_id=$1 AND idempotency_key=$2',[userId,`refund:${snapshot.invocation_id}`]);
 assert.equal(rows.length,0);
});
