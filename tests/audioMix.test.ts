import { describe, it, expect } from 'vitest';
import { buildAudioMixPlan, buildSubtitleMergeArgs, buildReencodeMergeArgs, offsetAudioInputLabels, resolveOriginalAudioLabel } from "../services/videoMerger";
describe('buildAudioMixPlan', () => {
  it('narration + bgm → concat then amix with bgm volume', () => {
    const plan = buildAudioMixPlan({ narrationPaths: ['n1.mp3', 'n2.mp3'], bgmPath: 'bgm.mp3', bgmVolume: 0.25 });
    expect(plan!.inputs).toEqual(['-i', 'n1.mp3', '-i', 'n2.mp3', '-stream_loop', '-1', '-i', 'bgm.mp3']);
    expect(plan!.filter).toBe('[0:a][1:a]concat=n=2:v=0:a=1,apad[narr];[2:a]volume=0.25[bgm];[narr][bgm]amix=inputs=2:duration=first[aout]');
    expect(plan!.outLabel).toBe('aout');
  });
  it('narration only → concat then anull out', () => {
    expect(buildAudioMixPlan({ narrationPaths: ['n1.mp3'] })!.filter)
      .toBe('[0:a]concat=n=1:v=0:a=1,apad[narr];[narr]anull[aout]');
  });
  it('bgm only → volume then out (loop input)', () => {
    const plan = buildAudioMixPlan({ narrationPaths: [], bgmPath: 'bgm.mp3' });
    expect(plan!.inputs).toEqual(['-stream_loop', '-1', '-i', 'bgm.mp3']);
    expect(plan!.filter).toBe('[0:a]volume=0.25[bgm];[bgm]anull[aout]');
  });
  it('nothing → null', () => {
    expect(buildAudioMixPlan({ narrationPaths: [] })).toBeNull();
  });
});
describe('buildSubtitleMergeArgs + audioMix', () => {
  it('offsets audio labels after subtitle PNG inputs and maps aout', () => {
    const plan = buildAudioMixPlan({ narrationPaths: ['n.mp3'], bgmPath: 'bgm.mp3' });
    const args = buildSubtitleMergeArgs({
      listFile: 'list.txt', outputName: 'out.mp4',
      overlays: [{ file: 's1.png', startSeconds: 0, endSeconds: 2 }],
      audioMix: plan!,
    });
    expect(args).toContain('-stream_loop');
    const fc = args[args.indexOf('-filter_complex') + 1];
    expect(fc).toContain('[1:v]');
    expect(fc).toContain('[2:a]concat=n=1:v=0:a=1,apad[narr]');
    expect(fc).toContain('[3:a]volume=0.25[bgm]');
    expect(args.filter(a => a === '-map')).toHaveLength(2);
    expect(args).toContain('[aout]');
  });
});


describe('timed narration',()=>{
 it('places each narration at its shot time and limits it to that shot',()=>{
  const plan=buildAudioMixPlan({narrationPaths:['a.mp3','b.mp3'],narrationTimings:[{startSeconds:0,durationSeconds:3},{startSeconds:8,durationSeconds:4}],bgmPath:'bgm.mp3'});
  expect(plan!.filter).toContain('atrim=duration=3');
  expect(plan!.filter).toContain('adelay=8000:all=1');
  expect(plan!.filter).toContain('atrim=duration=4');
  expect(plan!.filter).toContain('apad');
 });
 it('caps an indefinitely looped BGM at the real export duration',()=>{
  const mix=buildAudioMixPlan({narrationPaths:[],bgmPath:'music.mp3'});
  const args=buildSubtitleMergeArgs({listFile:'list.txt',outputName:'out.mp4',overlays:[{file:'s.png',startSeconds:0,endSeconds:2}],audioMix:mix!,duration:2.043});
  expect(args).toContain('-shortest');
  expect(args.slice(-3,-1)).toEqual(['-t','2.043']);
 });
 it('rejects mismatched or invalid narration timing',()=>{
  expect(()=>buildAudioMixPlan({narrationPaths:['a'],narrationTimings:[]})).toThrow();
  expect(()=>buildAudioMixPlan({narrationPaths:['a'],narrationTimings:[{startSeconds:-1,durationSeconds:3}]})).toThrow();
 });
});

describe('original audio mixing', () => {
  it('narration + bgm + original → amix inputs=3 anchored to original with limiter', () => {
    const plan = buildAudioMixPlan({ narrationPaths: ['n.mp3'], bgmPath: 'bgm.mp3', originalAudio: true });
    expect(plan!.inputs).toEqual(['-i', 'n.mp3', '-stream_loop', '-1', '-i', 'bgm.mp3']);
    expect(plan!.filter).toBe(
      '[orig:a]volume=1[origa];[0:a]concat=n=1:v=0:a=1,apad[narr];[1:a]volume=0.25[bgm];' +
      '[origa][narr][bgm]amix=inputs=3:duration=first:normalize=0,alimiter=limit=0.98:level=0[aout]'
    );
  });
  it('original + timed narration → amix anchored to original', () => {
    const plan = buildAudioMixPlan({
      narrationPaths: ['a.mp3'],
      narrationTimings: [{ startSeconds: 2, durationSeconds: 3 }],
      originalAudio: true,
    });
    expect(plan!.filter).toContain('[orig:a]volume=1[origa]');
    expect(plan!.filter).toContain('[origa][narr]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.98:level=0[aout]');
  });
  it('sentinel label is not shifted by offsetAudioInputLabels', () => {
    const plan = buildAudioMixPlan({ narrationPaths: ['n.mp3'], bgmPath: 'bgm.mp3', originalAudio: true })!;
    const shifted = offsetAudioInputLabels(plan.filter, 3);
    expect(shifted).toContain('[orig:a]');
    expect(shifted).toContain('[3:a]concat=n=1');
    expect(shifted).toContain('[4:a]volume=0.25');
  });
  it('resolveOriginalAudioLabel maps the sentinel to the concat video input', () => {
    expect(resolveOriginalAudioLabel('[orig:a]volume=1[origa]')).toBe('[0:a]volume=1[origa]');
    expect(resolveOriginalAudioLabel('[1:a]volume=0.25[bgm]')).toBe('[1:a]volume=0.25[bgm]');
  });
  it('subtitle path resolves the sentinel after shifting audio labels', () => {
    const plan = buildAudioMixPlan({ narrationPaths: ['n.mp3'], originalAudio: true })!;
    const args = buildSubtitleMergeArgs({
      listFile: 'list.txt', outputName: 'out.mp4',
      overlays: [{ file: 's1.png', startSeconds: 0, endSeconds: 1 }],
      audioMix: plan,
    });
    const fc = args[args.indexOf('-filter_complex') + 1];
    expect(fc).not.toContain('[orig:a]');
    expect(fc).toContain('[0:a]volume=1[origa]');
    expect(fc).toContain('[2:a]concat=n=1'); // narration shifted past video(0) + png(1)
    expect(fc).toContain('[origa][narr]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.98:level=0[aout]');
  });
  it('reencode path resolves the sentinel after shifting audio labels', () => {
    const plan = buildAudioMixPlan({ narrationPaths: ['n.mp3'], bgmPath: 'bgm.mp3', originalAudio: true })!;
    const args = buildReencodeMergeArgs({ listFile: 'list.txt', outputName: 'out.mp4', audioMix: plan });
    const fc = args[args.indexOf('-filter_complex') + 1];
    expect(fc).not.toContain('[orig:a]');
    expect(fc).toContain('[0:a]volume=1[origa]');
    expect(fc).toContain('[1:a]concat=n=1');
    expect(fc).toContain('[2:a]volume=0.25');
    expect(args).toContain('[aout]');
    expect(args).toContain('-shortest');
  });
  it('reencode path without audio mix keeps the fast stream-copy shape', () => {
    const args = buildReencodeMergeArgs({ listFile: 'list.txt', outputName: 'out.mp4' });
    expect(args).toEqual(['-y', '-f', 'concat', '-safe', '0', '-i', 'list.txt', '-c:v', 'libx264', '-preset', 'fast', '-crf', '23', '-c:a', 'aac', 'out.mp4']);
  });
  it('original audio without narration/bgm → null (original is kept via 0:a? mapping)', () => {
    expect(buildAudioMixPlan({ narrationPaths: [], originalAudio: true })).toBeNull();
  });
});


it('offsets narration inputs past the video input without changing filter output labels',()=>{
 const plan=buildAudioMixPlan({narrationPaths:['n.mp3'],narrationTimings:[{startSeconds:2,durationSeconds:3}]})!;
 expect(offsetAudioInputLabels(plan.filter,1)).toContain('[1:a]atrim=duration=3');
 expect(offsetAudioInputLabels(plan.filter,1)).toContain('[n0]');
});
