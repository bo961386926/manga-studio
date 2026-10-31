/** Read actual media duration; never silently use the requested generation duration. */
export function probeVideoDuration(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    let timer: ReturnType<typeof setTimeout>;
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.onloadedmetadata = null;
      video.onerror = null;
      const duration = video.duration;
      video.removeAttribute('src');
      video.load();
      if (error) reject(error);
      else if (!Number.isFinite(duration) || duration <= 0) reject(new Error('无法读取视频实际时长'));
      else resolve(duration);
    };
    video.preload = 'metadata';
    video.onloadedmetadata = () => finish();
    video.onerror = () => finish(new Error('无法读取视频实际时长'));
    timer = setTimeout(() => finish(new Error('读取视频时长超时')), 15000);
    video.src = url;
  });
}
import type { Shot } from '../types';


/** Limit metadata reads to one video at a time to avoid opening every clip at once. */
export async function withActualVideoDurations(shots: Shot[], probe = probeVideoDuration, onProgress?: (completed: number, total: number) => void): Promise<Shot[]> {
  const result: Shot[] = [];
  for (const [index, shot] of shots.entries()) {
    if (!shot.interval?.videoUrl) throw new Error(`第 ${index + 1} 个视频片段不存在`);
    try {
      result.push({ ...shot, interval: { ...shot.interval, duration: await probe(shot.interval.videoUrl) } });
      onProgress?.(index + 1, shots.length);
    } catch (error) {
      throw new Error(`第 ${index + 1} 个视频片段：${error instanceof Error ? error.message : '无法读取时长'}`);
    }
  }
  return result;
}
