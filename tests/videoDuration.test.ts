import { afterEach, describe, expect, it, vi } from 'vitest';
import { probeVideoDuration, withActualVideoDurations } from '../services/videoDuration';

describe('video duration probing', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  it('preserves clip order and project data while using actual durations', async () => {
    const shots = [{id:'a', interval:{videoUrl:'a.mp4',duration:10}}, {id:'b', interval:{videoUrl:'b.mp4',duration:10}}] as any;
    const probe = vi.fn(async (url:string) => url === 'a.mp4' ? 2.5 : 3.5);
    const result = await withActualVideoDurations(shots, probe);
    expect(result.map(shot => shot.interval?.duration)).toEqual([2.5, 3.5]);
    expect(probe.mock.calls.map(call => call[0])).toEqual(['a.mp4','b.mp4']);
    expect(shots[0].interval.duration).toBe(10);
  });
  it('reports each completed metadata read in order', async () => {
    const progress = vi.fn();
    await withActualVideoDurations([{interval:{videoUrl:'one'}},{interval:{videoUrl:'two'}}] as any, async () => 1, progress);
    expect(progress.mock.calls).toEqual([[1,2],[2,2]]);
  });
  it('identifies the clip whose metadata cannot be read', async () => {
    const shots = [{interval:{videoUrl:'ok'}},{interval:{videoUrl:'bad'}}] as any;
    await expect(withActualVideoDurations(shots, async url => {
      if (url === 'bad') throw new Error('读取失败');
      return 1;
    })).rejects.toThrow('第 2 个视频片段：读取失败');
  });
  it('identifies a missing clip before reading metadata', async () => {
    const probe = vi.fn();
    await expect(withActualVideoDurations([{interval:{}}] as any, probe)).rejects.toThrow('第 1 个视频片段不存在');
    expect(probe).not.toHaveBeenCalled();
  });
  it('returns real duration and releases the media element', async () => {
    const media: any = { duration: 4.25, removeAttribute: vi.fn(), load: vi.fn() };
    vi.stubGlobal('document', { createElement: () => media });
    const result = probeVideoDuration('/video');
    media.onloadedmetadata();
    expect(await result).toBe(4.25);
    expect(media.removeAttribute).toHaveBeenCalledWith('src');
    expect(media.load).toHaveBeenCalledOnce();
  });
  it('rejects invalid duration and times out when metadata never arrives', async () => {
    vi.useFakeTimers();
    const media: any = { duration: Infinity, removeAttribute: vi.fn(), load: vi.fn() };
    vi.stubGlobal('document', { createElement: () => media });
    const invalid = probeVideoDuration('/invalid');
    const rejected = expect(invalid).rejects.toThrow('无法读取视频实际时长');
    media.onloadedmetadata();
    await rejected;
    const timeout = probeVideoDuration('/slow');
    const timedOut = expect(timeout).rejects.toThrow('读取视频时长超时');
    await vi.advanceTimersByTimeAsync(15000);
    await timedOut;
  });
});
