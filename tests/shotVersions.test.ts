import { describe, it, expect } from 'vitest';
import { reconcileShot, selectShotVersion, shotStatus } from '../services/shotVersions';
import { recoverVideoJob } from '../services/videoRecovery';
import type { Shot } from '../types';
const shot = (): Shot => ({ id: 's1', sceneId: 'scene', characters: ['c1'], actionSummary: 'walk', cameraMovement: 'pan', keyframes: [{id:'k1', type:'start', visualPrompt:'old prompt', imageUrl:'old.png', status:'completed'}], interval: {id:'v1', startKeyframeId:'k1', endKeyframeId:'', duration:4, motionStrength:5, videoUrl:'old.mp4', status:'completed'} });
describe('shot version lifecycle', () => {
  it('records the recovered result while retaining the previous playable version and submitted inputs', () => {
    const before = shot();
    const pending = reconcileShot(before, {...before, interval:{...before.interval!, status:'generating', submissionKey:'key', pendingVideo:{duration:8,aspectRatio:'16:9',startKeyframeId:'k1',endKeyframeId:''}}}, null, 100);
    const recovered = recoverVideoJob(pending.interval!, {status:'succeeded', resultAssetId:'asset-1'});
    const finished = reconcileShot(pending, {...pending, sceneId:'later-edit', interval:recovered}, null, 200);
    expect(finished.versions?.filter(v => v.kind === 'video')).toHaveLength(2);
    expect(finished.versions?.find(v => v.url.endsWith('/asset-1/content'))?.inputs?.sceneId).toBe('scene');
    expect(finished.versions?.find(v => v.url === 'old.mp4')).toBeDefined();
  });
  it('retains a usable frame when regeneration starts and fails', () => {
    const before = shot();
    const pending = reconcileShot(before, {...before, keyframes:[{...before.keyframes[0], imageUrl:undefined, status:'generating'}]});
    expect(pending.keyframes[0].imageUrl).toBe('old.png');
    const failed = reconcileShot(pending, {...pending, keyframes:[{...pending.keyframes[0], imageUrl:undefined, status:'failed'}]});
    expect(failed.keyframes[0].imageUrl).toBe('old.png');
    expect(failed.versions?.filter(v => v.kind === 'start')).toHaveLength(1);
    expect(shotStatus(failed)).toBe('failed');
  });
  it('keeps both candidates and restores video duration on selection', () => {
    const before = shot();
    const next = reconcileShot(before, {...before, interval:{...before.interval!, duration:8, videoUrl:'new.mp4'}});
    expect(next.versions?.filter(v => v.kind === 'video')).toHaveLength(2);
    const old = next.versions!.find(v => v.url === 'old.mp4')!;
    const chosen = selectShotVersion(next, old.id);
    expect(chosen.interval?.videoUrl).toBe('old.mp4');
    expect(chosen.interval?.duration).toBe(4);
    expect(reconcileShot(next, chosen).versions).toHaveLength(3);
  });
  it('does not duplicate versions on replay or alter another shot', () => {
    const before = shot();
    const saved = reconcileShot(before, before);
    expect(reconcileShot(saved, saved).versions).toHaveLength(2);
    expect(before.versions).toBeUndefined();
    expect(selectShotVersion(saved, 'missing')).toBe(saved);
  });
  it('does not select versions while a generation is running', () => {
    const before = shot();
    const pending = reconcileShot(before, {...before, interval:{...before.interval!, status:'generating'}});
    expect(selectShotVersion(pending, pending.versions![0].id)).toBe(pending);
  });
  it('captures input context at submission, not at completion', () => {
    const before = shot();
    const pending = reconcileShot(before, {...before, interval:{...before.interval!, status:'generating'}}, null, 100);
    const finished = reconcileShot(pending, {...pending, sceneId:'changed', interval:{...pending.interval!, status:'completed', videoUrl:'new.mp4'}}, null, 200);
    expect(finished.versions!.find(v => v.url === 'new.mp4')?.inputs?.sceneId).toBe('scene');
  });

  it('clears the review marker only when a replacement video matches submitted text', () => {
    const before = { ...shot(), mediaNeedsReview: true };
    const pending = reconcileShot(before, { ...before, interval: { ...before.interval!, status: 'generating' } });
    const finished = reconcileShot(pending, { ...pending, interval: { ...pending.interval!, status: 'completed', videoUrl: 'new.mp4' } });
    expect(finished.mediaNeedsReview).toBe(false);
    const changedWhileRunning = reconcileShot(pending, { ...pending, actionSummary: 'later change', interval: { ...pending.interval!, status: 'completed', videoUrl: 'new.mp4' } });
    expect(changedWhileRunning.mediaNeedsReview).toBe(true);
  });
});
