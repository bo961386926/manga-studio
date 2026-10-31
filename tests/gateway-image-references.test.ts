import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/apiClient', () => ({ proxyFetch: vi.fn(), uploadMediaAsRef: vi.fn() }));
vi.mock('../services/modelGatewayClient', () => ({
  invokeChat: vi.fn(), invokeImage: vi.fn(), invokeVideo: vi.fn(), getJob: vi.fn(),
  makeIdempotencyKey: vi.fn(() => 'image-test-key'),
}));
vi.mock('../services/gatewayModels', () => ({
  loadGatewayModels: vi.fn(), invalidateGatewayModelCache: vi.fn(),
  resolveGatewayModel: vi.fn(),
}));
vi.mock('../services/modelRegistry', () => ({
  getGlobalApiKey: vi.fn(() => ''), setGlobalApiKey: vi.fn(),
  getApiBaseUrlForModel: vi.fn(() => '/'), getApiKeyForModel: vi.fn(() => ''),
  getModelById: vi.fn(), getModels: vi.fn(() => []), getActiveModel: vi.fn(() => ({ id: 'image-model', apiModel: 'image-model' })),
  getActiveChatModel: vi.fn(), getActiveVideoModel: vi.fn(), getActiveImageModel: vi.fn(),
}));

import { uploadMediaAsRef } from '../services/apiClient';
import { invokeImage } from '../services/modelGatewayClient';
import { resolveGatewayModel } from '../services/gatewayModels';

describe('gateway image reference uploads', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.mocked(resolveGatewayModel).mockResolvedValue({ id: 'image-model', name: '网关图片模型' } as any);
    vi.mocked(invokeImage).mockResolvedValue({ schemaVersion: 1, kind: 'asset', assetId: 'generated-image' } as any);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('does not submit image generation if any reference image upload fails', async () => {
    vi.mocked(uploadMediaAsRef)
      .mockResolvedValueOnce({ kind: 'media', id: 'uploaded-reference', contentType: 'image/png', sizeBytes: 8 })
      .mockRejectedValueOnce(new Error('reference upload failed'));
    const { generateImage } = await import('../services/geminiService');

    await expect(generateImage('保持角色一致', [
      'data:image/png;base64,reference-1',
      'data:image/png;base64,reference-2',
    ])).rejects.toThrow('参考图上传失败');
    expect(uploadMediaAsRef).toHaveBeenCalledTimes(2);
    expect(invokeImage).not.toHaveBeenCalled();
  });
});
