// Gateway orchestration: idempotent invocations, encrypted request/results,
// sync chat/image/video calls and async video jobs. All DB access runs inside
// a user-context transaction (RLS GUC). Upstream behavior is injectable (deps)
// so tests exercise real idempotency without network.
// Design source: self-hosted-cloud-models-design.md §5.3, §5.5, §9.
import crypto from 'node:crypto';
import { withUserContext, withTransaction } from '../db.js';
import { sealSecret, openSecret, requestHash } from './crypto.js';
import { PolicyError } from './policy.js';
import { uploadMedia, getMediaRecord, deleteMedia } from './media.js';
import { createNotification } from '../notifications.js';
import { ensureCreditAccount, deductCredits, refundCredits, creditCost } from '../credits.js';
import { rewardReferrerOnFirstSuccess } from '../activities.js';

export class IdempotencyConflictError extends PolicyError {
  constructor() {
    super('IDEMPOTENCY_CONFLICT', 'idempotency conflict: different request for same key', 409);
  }
}

// ---------- invocation storage (client-scoped for RLS) ----------

const findInvocation = async (client, { userId, operation, idempotencyKey }) => {
  const { rows } = await client.query(
    `SELECT * FROM model_invocations
     WHERE user_id = $1 AND operation = $2 AND idempotency_key = $3`,
    [userId, operation, idempotencyKey]
  );
  return rows[0] ?? null;
};

const insertInvocation = async (client, { userId, model, operation, idempotencyKey, hash, payload }) => {
  const sealed = sealSecret(JSON.stringify(payload), {
    ownerId: userId,
    recordId: 'request',
    field: operation,
  });
  const { rows } = await client.query(
    `INSERT INTO model_invocations
       (id, user_id, model_id, model_id_snapshot, operation, idempotency_key, request_hash,
        request_payload_ciphertext, request_payload_iv, request_payload_tag, request_payload_key_id,
        status)
     VALUES (gen_random_uuid(), $1, $2, $2, $3, $4, $5, $6, $7, $8, $9, 'created')
     ON CONFLICT (user_id, operation, idempotency_key) DO NOTHING
     RETURNING id`,
    [
      userId,
      model?.id ?? null,
      operation,
      idempotencyKey,
      hash,
      sealed.ciphertext,
      sealed.iv,
      sealed.tag,
      sealed.keyId,
    ]
  );
  return rows[0]?.id ?? null;
};

const openInvocationPayload = (inv) => {
  const raw = openSecret(
    {
      ciphertext: inv.request_payload_ciphertext,
      iv: inv.request_payload_iv,
      tag: inv.request_payload_tag,
      keyId: inv.request_payload_key_id,
    },
    { ownerId: inv.user_id, recordId: 'request', field: inv.operation, keyId: inv.request_payload_key_id }
  );
  return JSON.parse(raw);
};

const storeTextResult = async (client, { invocationId, text }) => {
  const sealed = sealSecret(text, { ownerId: invocationId, recordId: 'invocation', field: 'result_text' });
  await client.query(
    `UPDATE model_invocations
     SET result_text_ciphertext = $2, result_text_iv = $3, result_text_tag = $4, result_text_key_id = $5,
         status = 'succeeded', updated_at = NOW()
     WHERE id = $1`,
    [invocationId, sealed.ciphertext, sealed.iv, sealed.tag, sealed.keyId]
  );
};

const storeMediaResult = async (client, { invocationId, record }) => {
  await client.query(
    `UPDATE model_invocations
     SET result_media_asset_id = $2, status = 'succeeded', updated_at = NOW()
     WHERE id = $1`,
    [invocationId, record.id]
  );
  await client.query('UPDATE media_assets SET ref_count = ref_count + 1 WHERE id = $1', [record.id]);
};

export { storeTextResult, storeMediaResult };

const loadInvocationResult = async (client, inv) => {
  if (inv.result_text_ciphertext) {
    const text = openSecret(
      { ciphertext: inv.result_text_ciphertext, iv: inv.result_text_iv, tag: inv.result_text_tag, keyId: inv.result_text_key_id },
      { ownerId: inv.id, recordId: 'invocation', field: 'result_text', keyId: inv.result_text_key_id }
    );
    return { schemaVersion: 1, kind: 'chat', content: text, responseFormat: 'text' };
  }
  if (inv.result_media_asset_id) {
    const record = await getMediaRecord(inv.user_id, inv.result_media_asset_id);
    if (record) {
      return { schemaVersion: 1, kind: 'asset', assetId: record.id, contentType: record.content_type, sizeBytes: Number(record.size_bytes) };
    }
  }
  return { schemaVersion: 1, kind: 'job', jobId: inv.id, status: inv.status };
};

// ---------- sync invocation ----------

export const invokeSync = async ({ userId, isAdmin, model, provider, operation, idempotencyKey, payload, buildRequest, parseResponse, uploadResult, deps }) => {
  const canonical = JSON.stringify({ operation, payload });
  const hash = requestHash(canonical);

  const existing = await withUserContext({ userId, isAdmin }, async (client) => {
    return findInvocation(client, { userId, operation, idempotencyKey });
  });
  if (existing) {
    if (existing.request_hash !== hash) throw new IdempotencyConflictError();
    return withUserContext({ userId, isAdmin }, (client) => loadInvocationResult(client, existing));
  }

  let chargedCost = 0;
  const claim = await withUserContext({ userId, isAdmin }, async (client) => {
    const id = await insertInvocation(client, { userId, model, operation, idempotencyKey, hash, payload });
    if (!id) {
      const other = await findInvocation(client, { userId, operation, idempotencyKey });
      if (other && other.request_hash !== hash) throw new IdempotencyConflictError();
      return other ? { id: other.id, created: false } : null;
    }
    // 计量扣费：与 invocation 同事务（幂等重放不重复扣）
    chargedCost = await creditCost(client, operation);
    await deductCredits(client, { userId, cost: chargedCost, refId: id });
    await client.query(`UPDATE model_invocations SET status = 'submitting', updated_at = NOW() WHERE id = $1`, [id]);
    return { id, created: true };
  });
  const invocationId = claim?.id;
  if (!invocationId) throw new PolicyError('INTERNAL', 'failed to create invocation', 500);

  if (!claim.created) {
    return withUserContext({ userId, isAdmin }, async (client) => {
      const existing = await findInvocation(client, { userId, operation, idempotencyKey });
      return loadInvocationResult(client, existing);
    });
  }

  let upstreamResult;
  try {
    // buildRequest 的返回可能是裸 JSON body（chat）或 {kind, jsonBody|multipart}（image），
    // 这里归一化成 upstream caller 的参数形状再下发。此前 buildRequest 的产物从未
    // 传到 caller——同步调用一直是空 body POST（真 bug，被假 fetchUpstream 测试掩盖）。
    const built = buildRequest({ payload });
    const request =
      built && (built.jsonBody !== undefined || built.multipart) ? built : { jsonBody: built };
    upstreamResult = await deps.fetchUpstream({
      provider, model, operation, payload, parseResponse, ...request,
    });
  } catch (err) {
    await withUserContext({ userId, isAdmin }, async (client) => {
      await client.query(
        `UPDATE model_invocations SET status = 'failed', error_code = 'UPSTREAM_ERROR', error_message = $2, updated_at = NOW() WHERE id = $1`,
        [invocationId, String(err.message).slice(0, 500)]
      );
      // 上游提交失败未产生消耗 → 全额退款（幂等）
      await refundCredits(client, { userId, cost: chargedCost, refId: invocationId });
    });
    throw err;
  }

  return withUserContext({ userId, isAdmin }, async (client) => {
    const result = await uploadResult({ client, userId, invocationId, model, upstreamResult });
    // 被邀人首次成功调用 → 发放邀请人奖励
    await rewardReferrerOnFirstSuccess(client, userId);
    return result;
  });
};

// ---------- async video jobs ----------

export const createAsyncJob = async ({ userId, isAdmin, model, provider, idempotencyKey, payload, buildRequest, deps }) => {
  const operation = 'video';
  const canonical = JSON.stringify({ operation, payload });
  const hash = requestHash(canonical);

  const existing = await withUserContext({ userId, isAdmin }, (client) =>
    findInvocation(client, { userId, operation, idempotencyKey })
  );
  if (existing) {
    if (existing.request_hash !== hash) throw new IdempotencyConflictError();
    const job = await withUserContext({ userId, isAdmin }, (client) => findJobByInvocation(client, existing.id));
    if (job) return { schemaVersion: 1, kind: 'job', jobId: job.id, status: job.status };
    return { schemaVersion: 1, kind: 'job', jobId: existing.id, status: existing.status };
  }

  const claim = await withUserContext({ userId, isAdmin }, async (client) => {
    const id = await insertInvocation(client, { userId, model, operation, idempotencyKey, hash, payload });
    if (!id) {
      const other = await findInvocation(client, { userId, operation, idempotencyKey });
      if (other && other.request_hash !== hash) throw new IdempotencyConflictError();
      return other ? { id: other.id, created: false } : null;
    }
    const credentialVersionId = provider.credential?.versionId ?? null;
    // 计量扣费：与 job 创建同事务；submission_uncertain 不退款（见实施方案 §5.3）
    const cost = await creditCost(client, 'video');
    await deductCredits(client, { userId, cost, refId: id });
    await client.query(
      `INSERT INTO model_jobs (id, invocation_id, user_id, model_snapshot, credential_version_id, status, expires_at)
       VALUES (gen_random_uuid(), $1, $2, $3::jsonb, $4, 'created', NOW() + interval '24 hours')`,
      [
        id,
        userId,
        JSON.stringify({
          protocolPreset: model.protocol_preset,
          providerId: provider.id,
          modelId: model.id,
          apiModel: model.api_model,
          endpointPath: model.endpoint_path,
          baseUrl: provider.base_url,
          credentialVersionId,
        }),
        credentialVersionId,
      ]
    );
    return { id, created: true };
  });
  const invocationId = claim?.id;
  if (!invocationId) throw new PolicyError('INTERNAL', 'failed to create job', 500);

  const job = await withUserContext({ userId, isAdmin }, (client) => findJobByInvocation(client, invocationId));
  if (!job) throw new PolicyError('INTERNAL', 'job not found for invocation', 500);
  if (!claim.created) return { schemaVersion: 1, kind: 'job', jobId: job.id, status: job.status };
  await withUserContext({ userId, isAdmin }, (client) =>
    client.query(`UPDATE model_jobs SET status = 'submitting', attempt_count = attempt_count + 1, updated_at = NOW() WHERE id = $1`, [job.id])
  );

  let taskId;
  try {
    const upstream = await deps.fetchUpstream({ provider, model, operation, payload, buildRequest, parseResponse: deps.parseCreateResponse });
    taskId = upstream.taskId;
  } catch {
    // Unknown outcome: never auto-resubmit.
    await withUserContext({ userId, isAdmin }, (client) =>
      client.query(
        `UPDATE model_jobs SET status = 'submission_uncertain', updated_at = NOW() WHERE id = $1`,
        [job.id]
      )
    );
    // submission_uncertain 状态不退款（需人工介入），但记录等待解决
    // 后台调度器会定期检查并超过阈值后退款（见 resolveStaleUncertainJobs）
    return { schemaVersion: 1, kind: 'job', jobId: job.id, status: 'submission_uncertain' };
  }

  await withUserContext({ userId, isAdmin }, async (client) => {
    await client.query(
      `UPDATE model_jobs SET status = 'queued', upstream_task_id = $2, next_poll_at = NOW(), updated_at = NOW() WHERE id = $1`,
      [job.id, taskId]
    );
    await client.query(`UPDATE model_invocations SET status = 'submitting', updated_at = NOW() WHERE id = $1`, [invocationId]);
  });
  return { schemaVersion: 1, kind: 'job', jobId: job.id, status: 'queued' };
};

const findJobByInvocation = async (client, invocationId) => {
  const { rows } = await client.query('SELECT * FROM model_jobs WHERE invocation_id = $1', [invocationId]);
  return rows[0] ?? null;
};

export const findVideoJobByKey = async ({ userId, idempotencyKey }) =>
  withUserContext({ userId, isAdmin: false }, async (client) => {
    const { rows } = await client.query(
      `SELECT j.* FROM model_jobs j JOIN model_invocations i ON i.id = j.invocation_id
       WHERE j.user_id = $1 AND i.user_id = $1 AND i.operation = 'video' AND i.idempotency_key = $2`,
      [userId, idempotencyKey]
    );
    return rows[0] ?? null;
  });

export const findJob = async ({ userId, isAdmin, jobId }) => {
  return withUserContext({ userId, isAdmin }, async (client) => {
    const { rows } = await client.query(
      `SELECT j.*, i.model_id_snapshot, i.operation, i.result_media_asset_id
       FROM model_jobs j JOIN model_invocations i ON i.id = j.invocation_id
       WHERE j.id = $1 AND j.user_id = $2`,
      [jobId, userId]
    );
    return rows[0] ?? null;
  });
};

// Poll one queued/polling job: query upstream status and move to terminal.
export const pollJob = async ({ userId, isAdmin, job, deps }) => {
  if (job.status === 'cancel_requested') {
    return withUserContext({ userId, isAdmin }, async (client) => {
      await client.query(`UPDATE model_jobs SET status = 'cancelled', updated_at = NOW() WHERE id = $1`, [job.id]);
      return { ...job, status: 'cancelled' };
    });
  }
  if (job.expires_at && new Date(job.expires_at).getTime() < Date.now()) {
    return withUserContext({ userId, isAdmin }, async (client) => {
      await client.query(`UPDATE model_jobs SET status = 'expired', updated_at = NOW() WHERE id = $1`, [job.id]);
      // 任务过期未完成 → 退款
      await refundCredits(client, { userId, refId: job.invocation_id });
      return { ...job, status: 'expired' };
    });
  }
  if (!job.upstream_task_id) {
    return withUserContext({ userId, isAdmin }, async (client) => {
      await client.query(`UPDATE model_jobs SET status = 'submission_uncertain', updated_at = NOW() WHERE id = $1`, [job.id]);
      return { ...job, status: 'submission_uncertain' };
    });
  }

  let upstream;
  try {
    upstream = await deps.fetchJobStatus({ job, taskId: job.upstream_task_id });
  } catch {
    const attempts = job.attempt_count + 1;
    const backoff = Math.min(5000 * 2 ** Math.min(attempts, 6), 300000);
    return withUserContext({ userId, isAdmin }, async (client) => {
      await client.query(
        `UPDATE model_jobs SET attempt_count = $2, next_poll_at = NOW() + ($3 || ' milliseconds')::interval, updated_at = NOW() WHERE id = $1`,
        [job.id, attempts, backoff]
      );
      return { ...job, attempt_count: attempts };
    });
  }

  if (upstream.state === 'waiting') {
    return withUserContext({ userId, isAdmin }, async (client) => {
      const { rows } = await client.query(
        `UPDATE model_jobs SET status = 'polling', attempt_count = attempt_count + 1, next_poll_at = NOW() + interval '5 seconds', updated_at = NOW()
         WHERE id = $1 AND user_id = $2 AND status IN ('queued', 'polling') RETURNING *`,
        [job.id, userId]
      );
      if (rows[0]) return rows[0];
      const current = await client.query('SELECT * FROM model_jobs WHERE id = $1 AND user_id = $2', [job.id, userId]);
      return current.rows[0] ?? null;
    });
  }
  if (upstream.state === 'failure') {
    return withUserContext({ userId, isAdmin }, async (client) => {
      const { rows } = await client.query(
        `UPDATE model_jobs SET status = 'failed', error_code = 'UPSTREAM_FAILED', error_message = $2, updated_at = NOW()
         WHERE id = $1 AND user_id = $3 AND status IN ('queued', 'polling') RETURNING *`,
        [job.id, String(upstream.error || 'upstream failed').slice(0, 500), userId]
      );
      if (!rows[0]) {
        const current = await client.query('SELECT * FROM model_jobs WHERE id = $1 AND user_id = $2', [job.id, userId]);
        return current.rows[0] ?? null;
      }
      await client.query(`UPDATE model_invocations SET status = 'failed', updated_at = NOW() WHERE id = $1`, [job.invocation_id]);
      // 上游执行失败 → 退款（幂等，使用 invocation_id 作 idempotency_key）
      await refundCredits(client, { userId, refId: job.invocation_id });
      await createNotification(client, { userId: job.user_id, kind: 'job_failed', payload: { jobId: job.id } });
      return rows[0];
    });
  }

  // success: download content through the same hardened fetch path.
  try {
    const media = await deps.downloadJobResult({ job, resourceId: upstream.resourceId });
    const record = await uploadMedia({
      userId: job.user_id,
      buffer: media.buffer,
      contentType: media.contentType,
      checksumSha256: crypto.createHash('sha256').update(media.buffer).digest('hex'),
    });
    return withUserContext({ userId, isAdmin }, async (client) => {
      const { rows } = await client.query(
        `UPDATE model_jobs SET status = 'succeeded', result_origin = 'downloaded', result_object_key = $2,
                result_content_type = $3, result_size_bytes = $4, updated_at = NOW()
         WHERE id = $1 AND user_id = $5 AND status IN ('queued', 'polling') RETURNING *`,
        [job.id, record.object_key, record.content_type, record.size_bytes, userId]
      );
      if (!rows[0]) {
        await deleteMedia(userId, record.id);
        const current = await client.query('SELECT * FROM model_jobs WHERE id = $1 AND user_id = $2', [job.id, userId]);
        return current.rows[0] ?? null;
      }
      await client.query(
        `UPDATE model_invocations SET result_media_asset_id = $2, status = 'succeeded', updated_at = NOW() WHERE id = $1`,
        [job.invocation_id, record.id]
      );
      await client.query('UPDATE media_assets SET ref_count = ref_count + 1 WHERE id = $1', [record.id]);
      await createNotification(client, { userId: job.user_id, kind: 'job_done', payload: { jobId: job.id } });
      return { ...rows[0], result_media_asset_id: record.id };
    });
  } catch (err) {
    return withUserContext({ userId, isAdmin }, async (client) => {
      const { rows } = await client.query(
        `UPDATE model_jobs SET status = 'failed', error_code = 'DOWNLOAD_FAILED', error_message = $2, updated_at = NOW()
         WHERE id = $1 AND user_id = $3 AND status IN ('queued', 'polling') RETURNING *`,
        [job.id, String(err.message).slice(0, 500), userId]
      );
      if (!rows[0]) {
        const current = await client.query('SELECT * FROM model_jobs WHERE id = $1 AND user_id = $2', [job.id, userId]);
        return current.rows[0] ?? null;
      }
      // 下载失败 → 退款
      await refundCredits(client, { userId, refId: job.invocation_id });
      return rows[0];
    });
  }
};

export const cancelJob = async ({ userId, isAdmin, jobId }) => {
  const job = await findJob({ userId, isAdmin, jobId });
  if (!job) return null;
  if (['succeeded', 'failed', 'cancelled', 'expired'].includes(job.status)) return job;
  return withUserContext({ userId, isAdmin }, async (client) => {
    const { rows } = await client.query(
      `UPDATE model_jobs SET status = 'cancel_requested', cancel_requested_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND status NOT IN ('succeeded', 'failed', 'cancelled', 'expired', 'cancel_requested') RETURNING *`,
      [jobId, userId]
    );
    if (!rows[0]) {
      const current = await client.query('SELECT * FROM model_jobs WHERE id = $1 AND user_id = $2', [jobId, userId]);
      return current.rows[0] ?? null;
    }
    await client.query(`UPDATE model_invocations SET status = 'cancelled', updated_at = NOW() WHERE id = $1`, [job.invocation_id]);
    // 用户主动取消 → 退款
    await refundCredits(client, { userId, refId: job.invocation_id });
    return rows[0];
  });
};

// Resolve stale submission_uncertain jobs: if stuck > 1 hour, refund and mark failed.
// Called by background scheduler (e.g., every 10 minutes).
export const resolveStaleUncertainJobs = async () => {
  const maxAgeMs = 60 * 60 * 1000; // 1 hour
  const cutoff = new Date(Date.now() - maxAgeMs).toISOString();

  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT id, user_id, invocation_id FROM model_jobs
       WHERE status = 'submission_uncertain' AND updated_at < $1`,
      [cutoff]
    );
    let resolved = 0;
    for (const job of rows) {
      await refundCredits(client, { userId: job.user_id, refId: job.invocation_id });
      await client.query(
        `UPDATE model_jobs SET status = 'failed', error_code = 'SUBMISSION_TIMEOUT', error_message = 'Submission outcome unknown for > 1 hour, auto-refunded', updated_at = NOW() WHERE id = $1`,
        [job.id]
      );
      await client.query(`UPDATE model_invocations SET status = 'failed', updated_at = NOW() WHERE id = $1`, [job.invocation_id]);
      resolved++;
    }
    return { resolved, cutoff };
  });
};
