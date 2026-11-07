// Authenticated gateway client. The browser sends only modelId + operation +
// business params + Idempotency-Key; never targetUrl or credentials.
import { apiFetch } from './storageService';
import type {
  ChatInvokeV1,
  ChatResultV1,
  ImageInvokeV1,
  VideoInvokeV1,
  AssetResultV1,
  JobAcceptedV1,
  GatewayResultV1,
  GatewayApiError,
  ProviderDTO,
  ModelDTO,
  ProviderPresetDTO,
  ModelOperation,
} from '../types/modelGateway';

// Stable idempotency key per user action: deterministic for retries of the
// same logical action, unique across actions.
export const makeIdempotencyKey = (action: string): string => {
  const nonce =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${action}-${nonce}`;
};

const toApiError = async (res: Response): Promise<GatewayApiError> => {
  let body: any = {};
  try {
    body = await res.json();
  } catch {
    // ignore
  }
  const err = new Error(body?.error?.message || `HTTP ${res.status}`) as GatewayApiError;
  err.code = body?.error?.code;
  err.status = res.status;
  err.requestId = body?.error?.requestId;
  err.retryable = body?.error?.retryable;
  return err;
};

interface InvokeOptions {
  signal?: AbortSignal;
}

export const invokeChat = async (
  modelId: string,
  params: Omit<ChatInvokeV1, 'schemaVersion'>,
  idempotencyKey: string,
  opts: InvokeOptions = {}
): Promise<ChatResultV1> => {
  return apiFetch(`/model-invocations/invocations`, {
    method: 'POST',
    signal: opts.signal,
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify({ modelId, operation: 'chat', ...params }),
  });
};

export const invokeImage = async (
  modelId: string,
  params: Omit<ImageInvokeV1, 'schemaVersion'>,
  idempotencyKey: string,
  opts: InvokeOptions = {}
): Promise<AssetResultV1> => {
  return apiFetch(`/model-invocations/invocations`, {
    method: 'POST',
    signal: opts.signal,
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify({ modelId, operation: 'image', ...params }),
  });
};

export const invokeVideo = async (
  modelId: string,
  params: Omit<VideoInvokeV1, 'schemaVersion'>,
  idempotencyKey: string,
  opts: InvokeOptions = {}
): Promise<JobAcceptedV1> => {
  return apiFetch(`/model-invocations/invocations`, {
    method: 'POST',
    signal: opts.signal,
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify({ modelId, operation: 'video', ...params }),
  });
};

export const getJob = async (jobId: string, opts: InvokeOptions = {}): Promise<any> => {
  return apiFetch(`/model-invocations/jobs/${jobId}`, {signal:opts.signal});
};

/** Find a previously submitted video without creating another upstream job. */
export const findVideoJobByKey = async (idempotencyKey: string, opts: InvokeOptions = {}): Promise<{ jobId: string; status: string }> => {
  return apiFetch('/model-invocations/video-job-by-key', {
    signal: opts.signal,
    headers: { 'Idempotency-Key': idempotencyKey },
  });
};

export const cancelJob = async (jobId: string): Promise<any> => {
  return apiFetch(`/model-invocations/jobs/${jobId}/cancel`, { method: 'POST' });
};

export const testModel = async (
  modelId: string,
  operation: ModelOperation,
  confirmCharge: boolean
): Promise<GatewayResultV1> => {
  if (!confirmCharge) {
    const err = new Error('charge confirmation required') as GatewayApiError;
    err.code = 'CHARGE_CONFIRMATION_REQUIRED';
    err.status = 409;
    throw err;
  }
  return apiFetch(`/model-invocations/test`, {
    method: 'POST',
    body: JSON.stringify({ modelId, operation, confirmCharge: true }),
  });
};

// ---------- Provider / Model CRUD ----------

export const listProviders = async (): Promise<ProviderDTO[]> => {
  const res = await apiFetch(`/model-invocations/providers`);
  return Array.isArray(res?.providers) ? res.providers : [];
};

export const createProvider = async (input: {
  name: string;
  baseUrl: string;
  authType: 'none' | 'bearer' | 'api-key-header';
  authHeaderName?: string;
  scope?: 'private' | 'shared';
}): Promise<{ id: string }> => {
  return apiFetch(`/model-invocations/providers`, { method: 'POST', body: JSON.stringify(input) });
};

export const setProviderCredential = async (providerId: string, secret: string): Promise<void> => {
  await apiFetch(`/model-invocations/providers/${providerId}/credential`, {
    method: 'POST',
    body: JSON.stringify({ secret }),
  });
};

export const deleteProvider = async (providerId: string): Promise<void> => {
  await apiFetch(`/model-invocations/providers/${providerId}`, { method: 'DELETE' });
};

export const listModels = async (): Promise<ModelDTO[]> => {
  const res = await apiFetch(`/model-invocations/models`);
  return Array.isArray(res?.models) ? res.models : [];
};

export const createModel = async (input: {
  providerId: string;
  name: string;
  apiModel: string;
  capability: 'chat' | 'image' | 'video' | 'tts';
  adapterKind: string;
  protocolPreset: string;
  endpointPath: string;
  /** 同服务商不同能力走不同根路径时使用（例：MiniMax 视频在 /v2） */
  baseUrlOverride?: string;
  accessLevel?: 'verified' | 'vip' | 'admin';
}): Promise<{ id: string }> => {
  return apiFetch(`/model-invocations/models`, { method: 'POST', body: JSON.stringify(input) });
};

// ---------- 服务商预设 / 拉取模型（用户不手填地址与协议） ----------

export const listProviderPresets = async (): Promise<ProviderPresetDTO[]> => {
  const res = await apiFetch(`/model-invocations/provider-presets`);
  return Array.isArray(res?.presets) ? res.presets : [];
};

/** 用已保存的凭据向服务商拉取可用模型（服务端解密注入，浏览器不接触 Key）。 */
export const discoverProviderModels = async (
  providerId: string
): Promise<Array<{ apiModel: string; ownedBy: string | null }>> => {
  const res = await apiFetch(`/model-invocations/providers/${providerId}/discover-models`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
  return Array.isArray(res?.models) ? res.models : [];
};

// 服务商预设 DTO 定义在共享类型里，避免多处重复（组件与网关客户端同源）
export type { ProviderPresetDTO };


export const deleteModel = async (modelId: string): Promise<void> => {
  await apiFetch(`/model-invocations/models/${modelId}`, { method: 'DELETE' });
};

// TTS 配音：OpenAI 兼容 /audio/speech，返回音频媒体资产。
export interface TtsResultV1 { schemaVersion: 1; kind: 'asset'; assetId: string; contentType: string; sizeBytes: number; }
export const invokeTts = async (
  modelId: string,
  params: { prompt: string; voice?: string; speed?: number },
  idempotencyKey: string,
  opts: InvokeOptions = {}
): Promise<TtsResultV1> => {
  return apiFetch(`/model-invocations/invocations`, {
    method: 'POST',
    signal: opts.signal,
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify({ modelId, operation: 'tts', ...params }),
  });
};
