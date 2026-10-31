/**
 * 网关视频任务的显式模型解析（多服务商改造）：
 * - generateVideoGatewayJob 不再看客户端目录的"激活模型"adapter_kind（那条
 *   路径对种子模型永远不成立，等于死路），改为经统一解析器解析显式 modelId
 *   （选择器新值 = 网关模型 id），单模型场景仍自动采用；
 * - 没有可用网关视频模型时给出可执行中文报错。
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const videoModel = {
  id: 'gw-v',
  name: '网关视频',
  apiModel: 'seedance-1',
  capability: 'video',
  adapterKind: 'gateway',
  endpointPath: '/videos',
  accessLevel: 'verified',
  enabled: true,
  providerScope: 'shared',
  providerName: '测试服务商',
};

const stubFetch = (models: unknown[]) =>
  vi.fn(async (url: string) => {
    if (String(url).includes('/model-invocations/models')) {
      return { ok: true, status: 200, json: async () => ({ models }) };
    }
    if (String(url).includes('/model-invocations/invocations')) {
      return { ok: true, status: 200, json: async () => ({ schemaVersion: 1, kind: 'job', jobId: 'job-1' }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  });

describe('generateVideoGatewayJob（显式模型解析）', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    const { invalidateGatewayModelCache } = await import('../services/gatewayModels');
    invalidateGatewayModelCache();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses the caller-provided submission key for video creation', async () => {
    const base = stubFetch([videoModel]);
    const fetchMock = vi.fn(async (url: string, opts?: any) => base(url));
    vi.stubGlobal('fetch', fetchMock);
    const { generateVideoGatewayJob } = await import('../services/modelService');
    await generateVideoGatewayJob({ prompt: 'test', modelId: 'gw-v', idempotencyKey: 'persisted-key' });
    const call = fetchMock.mock.calls.find(c => c[0].endsWith('/invocations'))!;
    expect(call[1].headers['Idempotency-Key']).toBe('persisted-key');
  });

  it('does not submit video if frame upload fails', async () => {
    const base = stubFetch([videoModel]);
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/media-assets')) return { ok: false, status: 500, json: async () => ({ error: 'upload failed' }) };
      return base(url);
    });
    vi.stubGlobal('fetch', fetchMock);
    const { generateVideoGatewayJob } = await import('../services/modelService');
    await expect(generateVideoGatewayJob({ prompt: 'test', modelId: 'gw-v', startImage: 'data:image/png;base64,start', idempotencyKey: 'key' })).rejects.toThrow();
    expect(fetchMock.mock.calls.some(c => c[0].endsWith('/invocations'))).toBe(false);
  });

  it('显式 modelId → 按统一解析器路由并提交该模型', async () => {
    const fetchMock = stubFetch([videoModel]);
    vi.stubGlobal('fetch', fetchMock);
    const { generateVideoGatewayJob } = await import('../services/modelService');
    const accepted = await generateVideoGatewayJob({
      prompt: '一段视频',
      aspectRatio: '16:9',
      duration: 8,
      modelId: 'gw-v',
    } as any);
    expect((accepted as any).jobId).toBe('job-1');
    const invCall = fetchMock.mock.calls.find((c) => String(c[0]).includes('/invocations'));
    expect(JSON.parse((invCall as any)[1].body).modelId).toBe('gw-v');
  });

  it('uploads both frame references and sends their asset ids', async () => {
    const base = stubFetch([videoModel]);
    const fetchMock = vi.fn(async (url: string, opts?: any) => {
      if (url.endsWith('/media-assets')) return {ok:true, json:async () => ({assetId: JSON.parse(opts.body).dataUrl === 'data:image/png;base64,start' ? 'start-id' : 'end-id'})};
      return base(url);
    });
    vi.stubGlobal('fetch', fetchMock);
    const { generateVideoGatewayJob } = await import('../services/modelService');
    await generateVideoGatewayJob({prompt:'test', modelId:'gw-v', startImage:'data:image/png;base64,start', endImage:'data:image/png;base64,end'});
    const call = fetchMock.mock.calls.find(c => c[0].endsWith('/invocations'))!;
    expect(JSON.parse(call[1].body)).toMatchObject({startAssetId:'start-id', endAssetId:'end-id'});
  });

  it('marks a lost submission response as uncertain rather than safely retryable', async () => {
    const base = stubFetch([videoModel]);
    vi.stubGlobal('fetch', vi.fn(async (url:string) => {
      if (String(url).endsWith('/invocations')) throw new TypeError('network lost');
      return base(url);
    }));
    const {generateVideoGatewayJob, VideoSubmissionUncertainError} = await import('../services/modelService');
    await expect(generateVideoGatewayJob({prompt:'test',modelId:'gw-v'})).rejects.toBeInstanceOf(VideoSubmissionUncertainError);
  });

  it('treats a 500 submission response as uncertain; a 400 remains a clear rejection', async () => {
    const base=stubFetch([videoModel]);
    let status=500;
    vi.stubGlobal('fetch',vi.fn(async (url:string)=>String(url).endsWith('/invocations')?{ok:false,status,json:async()=>({error:'failed'})}:base(url)));
    const {generateVideoGatewayJob,VideoSubmissionUncertainError}=await import('../services/modelService');
    await expect(generateVideoGatewayJob({prompt:'test',modelId:'gw-v'})).rejects.toBeInstanceOf(VideoSubmissionUncertainError);
    status=400;
    try {await generateVideoGatewayJob({prompt:'test',modelId:'gw-v'});throw new Error('expected rejection')} catch(e){expect(e).not.toBeInstanceOf(VideoSubmissionUncertainError);expect((e as any).status).toBe(400)}
  });

  it('没有可用网关视频模型 → 明确中文报错', async () => {
    vi.stubGlobal('fetch', stubFetch([]));
    const { generateVideoGatewayJob } = await import('../services/modelService');
    await expect(generateVideoGatewayJob({ prompt: '一段视频' } as any)).rejects.toThrow(/网关视频模型/);
  });
});
