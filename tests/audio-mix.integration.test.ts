import { describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildAudioMixPlan, buildSubtitleMergeArgs, buildReencodeMergeArgs, offsetAudioInputLabels } from '../services/videoMerger';

const available = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0;

describe.skipIf(!available)('real ffmpeg audio export', () => {
  it('combines two shots, burned subtitles and delayed narration with bounded duration', () => {
    const dir = mkdtempSync(join(tmpdir(), 'manga-combined-'));
    const run = (args: string[]) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { cwd: dir, timeout: 20000 });
    try {
      run(['-f','lavfi','-i','color=size=128x128:rate=10:duration=1','-c:v','libx264','shot.mp4']);
      run(['-f','lavfi','-i','color=white:size=32x16','-frames:v','1','subtitle.png']);
      run(['-f','lavfi','-i','sine=frequency=1000:duration=0.4','narration.wav']);
      writeFileSync(join(dir, 'list.txt'), "file 'shot.mp4'\nfile 'shot.mp4'\n");
      const audioMix = buildAudioMixPlan({narrationPaths:['narration.wav'],narrationTimings:[{startSeconds:1,durationSeconds:1}]})!;
      run(buildSubtitleMergeArgs({listFile:'list.txt',outputName:'combined.mp4',overlays:[{file:'subtitle.png',startSeconds:0.1,endSeconds:0.8}],audioMix}));
      const duration = Number(execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1','combined.mp4'],{cwd:dir,encoding:'utf8'}).trim());
      expect(duration).toBeGreaterThanOrEqual(1.9);
      expect(duration).toBeLessThan(2.3);
      const audio = execFileSync('ffmpeg',['-v','error','-i','combined.mp4','-f','s16le','-ac','1','-ar','8000','-'],{cwd:dir,timeout:20000});
      const peak = (start: number, end: number) => {
        let result = 0;
        for (let i = start * 16000; i < Math.min(end * 16000, audio.length); i += 2) result = Math.max(result, Math.abs(audio.readInt16LE(i)));
        return result;
      };
      expect(peak(0.1,0.7)).toBeLessThan(100);
      expect(peak(1.1,1.3)).toBeGreaterThan(500);
    } finally { rmSync(dir, {recursive:true,force:true}); }
  }, 30000);
  it('retains source audio when burning subtitles without replacement audio', () => {
    const dir = mkdtempSync(join(tmpdir(), 'manga-subtitle-'));
    const run = (args: string[]) => execFileSync('ffmpeg', ['-v', 'error', ...args], { cwd: dir, timeout: 20000 });
    try {
      run(['-y','-f','lavfi','-i','color=size=128x128:rate=10:duration=1','-f','lavfi','-i','sine=frequency=440:duration=1','-c:v','libx264','-c:a','aac','-shortest','video.mp4']);
      run(['-y','-f','lavfi','-i','color=white:size=32x16','-frames:v','1','subtitle.png']);
      writeFileSync(join(dir, 'list.txt'), "file 'video.mp4'\n");
      run(buildSubtitleMergeArgs({listFile:'list.txt',outputName:'out.mp4',overlays:[{file:'subtitle.png',startSeconds:0,endSeconds:1}]}));
      const streams = execFileSync('ffprobe',['-v','error','-select_streams','a','-show_entries','stream=codec_type','-of','csv=p=0','out.mp4'],{cwd:dir,encoding:'utf8'});
      expect(streams.trim()).toBe('audio');
      run(['-y','-f','lavfi','-i','color=size=128x128:rate=10:duration=1','-c:v','libx264','silent.mp4']);
      writeFileSync(join(dir, 'list.txt'), "file 'silent.mp4'\n");
      run(buildSubtitleMergeArgs({listFile:'list.txt',outputName:'silent-out.mp4',overlays:[{file:'subtitle.png',startSeconds:0,endSeconds:1}]}));
      const silentStreams = execFileSync('ffprobe',['-v','error','-select_streams','a','-show_entries','stream=codec_type','-of','csv=p=0','silent-out.mp4'],{cwd:dir,encoding:'utf8'});
      expect(silentStreams.trim()).toBe('');
    } finally { rmSync(dir, {recursive:true,force:true}); }
  }, 30000);
  it('places narration after a silent shot and finishes looping music with the video', () => {
    const dir = mkdtempSync(join(tmpdir(), 'manga-audio-'));
    const run = (args: string[]) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { timeout: 20000 });
    try {
      const video = join(dir, 'video.mp4');
      const narration = join(dir, 'narration.wav');
      const music = join(dir, 'music.wav');
      const output = join(dir, 'output.mp4');
      run(['-f', 'lavfi', '-i', 'color=size=64x64:rate=10:duration=2', '-c:v', 'libx264', video]);
      run(['-f', 'lavfi', '-i', 'sine=frequency=1000:duration=0.4', narration]);
      run(['-f', 'lavfi', '-i', 'sine=frequency=200:duration=0.4', music]);
      const plan = buildAudioMixPlan({ narrationPaths: [narration], narrationTimings: [{ startSeconds: 1, durationSeconds: 0.5 }] })!;
      run(['-i', video, ...plan.inputs, '-filter_complex', offsetAudioInputLabels(plan.filter, 1), '-map', '0:v', '-map', '[aout]', '-c:v', 'libx264', '-c:a', 'aac', '-shortest', output]);
      const audio = execFileSync('ffmpeg', ['-v', 'error', '-i', output, '-f', 's16le', '-ac', '1', '-ar', '8000', '-'], { timeout: 20000 });
      const peak = (start: number, end: number) => {
        let result = 0;
        for (let i = start * 16000; i < Math.min(end * 16000, audio.length); i += 2) result = Math.max(result, Math.abs(audio.readInt16LE(i)));
        return result;
      };
      expect(peak(0.1, 0.7)).toBeLessThan(100);
      expect(peak(1.1, 1.3)).toBeGreaterThan(500);
      const musicPlan = buildAudioMixPlan({ narrationPaths: [], bgmPath: music })!;
      run(['-i', video, ...musicPlan.inputs, '-filter_complex', offsetAudioInputLabels(musicPlan.filter, 1), '-map', '0:v', '-map', '[aout]', '-c:v', 'libx264', '-c:a', 'aac', '-shortest', output]);
      const duration = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', output], { encoding: 'utf8' }).trim());
      expect(duration).toBeGreaterThanOrEqual(1.9);
      expect(duration).toBeLessThan(2.3);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60000);
});
describe.skipIf(!available)('real ffmpeg original-audio mixing', () => {
  it('mixes original audio with narration and bgm, keeps loudness bounded by the limiter', () => {
    const dir = mkdtempSync(join(tmpdir(), 'manga-origmix-'));
    const run = (args: string[]) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { cwd: dir, timeout: 30000 });
    try {
      // 原声 200Hz、旁白 1000Hz、BGM 6000Hz：用滤波带分离三路信号
      run(['-f','lavfi','-i','color=size=64x64:rate=10:duration=2','-f','lavfi','-i','sine=frequency=200:duration=2','-c:v','libx264','-c:a','aac','-shortest','video.mp4']);
      run(['-f','lavfi','-i','sine=frequency=1000:duration=0.4','narration.wav']);
      run(['-f','lavfi','-i','sine=frequency=6000:duration=0.4','music.wav']);
      writeFileSync(join(dir, 'list.txt'), "file 'video.mp4'\n");

      const plan = buildAudioMixPlan({
        narrationPaths: ['narration.wav'],
        narrationTimings: [{ startSeconds: 0.5, durationSeconds: 0.4 }],
        bgmPath: 'music.wav',
        bgmVolume: 0.25,
        originalAudio: true,
      })!;
      run(buildReencodeMergeArgs({ listFile: 'list.txt', outputName: 'keep.mp4', audioMix: plan }));

      const duration = Number(execFileSync('ffprobe', ['-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1','keep.mp4'], { cwd: dir, encoding: 'utf8' }).trim());
      expect(duration).toBeGreaterThanOrEqual(1.9);
      expect(duration).toBeLessThan(2.3);

      // 全曲峰值不超过限幅上限（0.98 满刻度），证明叠加未削波
      const full = execFileSync('ffmpeg', ['-v','error','-i','keep.mp4','-f','s16le','-ac','1','-ar','8000','-'], { cwd: dir, timeout: 20000 });
      let maxAbs = 0;
      for (let i = 0; i + 1 < full.length; i += 2) maxAbs = Math.max(maxAbs, Math.abs(full.readInt16LE(i)));
      expect(maxAbs).toBeLessThanOrEqual(32200);

      // 低频带（<500Hz）只含原声：旁白/BGM 频率在带外
      const lowBand = (file: string) => execFileSync('ffmpeg', ['-v','error','-i',file,'-af','lowpass=f=500','-f','s16le','-ac','1','-ar','8000','-'], { cwd: dir, timeout: 20000 });
      const peakOf = (buf: Buffer, start: number, end: number) => {
        let result = 0;
        for (let i = start * 16000; i < Math.min(end * 16000, buf.length); i += 2) result = Math.max(result, Math.abs(buf.readInt16LE(i)));
        return result;
      };
      const keepLow = lowBand('keep.mp4');
      expect(peakOf(keepLow, 1.5, 1.9)).toBeGreaterThan(1000); // 旁白结束后原声仍在

      // 对照：不保留原声时同一低频窗口只剩带外 BGM，接近静音
      const planNo = buildAudioMixPlan({
        narrationPaths: ['narration.wav'],
        narrationTimings: [{ startSeconds: 0.5, durationSeconds: 0.4 }],
        bgmPath: 'music.wav',
        bgmVolume: 0.25,
      })!;
      run(buildReencodeMergeArgs({ listFile: 'list.txt', outputName: 'replace.mp4', audioMix: planNo }));
      const replaceLow = lowBand('replace.mp4');
      expect(peakOf(replaceLow, 1.5, 1.9)).toBeLessThan(300);

      // 800–3000Hz 带内旁白在混音输出中仍清晰
      const narrBand = execFileSync('ffmpeg', ['-v','error','-i','keep.mp4','-af','highpass=f=800,lowpass=f=3000','-f','s16le','-ac','1','-ar','8000','-'], { cwd: dir, timeout: 20000 });
      expect(peakOf(narrBand, 0.55, 0.85)).toBeGreaterThan(1000);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }, 60000);
});
