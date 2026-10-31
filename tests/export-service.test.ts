import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadMasterVideo, downloadSourceAssets } from '../services/exportService';

describe('downloadMasterVideo', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const stubDownloadDom = () => {
    const click = vi.fn();
    const anchor = { href: '', download: '', click, remove: vi.fn() };
    vi.stubGlobal('document', {
      createElement: vi.fn(() => anchor),
      body: { appendChild: vi.fn(), removeChild: vi.fn() },
    });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
    return click;
  };

  it('fails instead of downloading an incomplete ZIP when a clip cannot be fetched', async () => {
    const click = stubDownloadDom();
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({ ok: true, blob: async () => new Uint8Array([1, 2, 3]) })
      .mockResolvedValueOnce({ ok: false, statusText: 'Not Found' }));

    await expect(downloadMasterVideo({
      id: 'project', title: '测试项目', shots: [
        { id: 'shot-0', interval: { videoUrl: '/valid.mp4' } },
        { id: 'shot-1', interval: { videoUrl: '/missing.mp4' } },
      ],
    } as any)).rejects.toThrow('未能下载 1 个视频片段');

    expect(click).not.toHaveBeenCalled();
  });

  it('fails instead of downloading an incomplete ZIP when a source asset cannot be fetched', async () => {
    const click = stubDownloadDom();
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, statusText: 'Not Found' })));

    await expect(downloadSourceAssets({
      id: 'project', title: '测试项目', shots: [],
      scriptData: { characters: [{ name: '主角', referenceImage: '/missing.png' }], scenes: [] },
    } as any)).rejects.toThrow('未能下载 1 个资源');

    expect(click).not.toHaveBeenCalled();
  });
});
