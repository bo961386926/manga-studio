import type {ProjectState, Shot, VideoInterval} from '../types';
import { reconcileShot } from './shotVersions';
/** Ensure the inputs and interval still match the user's original action. */
export function canStartVideoSubmission(current: Shot | undefined, requested: Shot): boolean {
 if (!current || current.id !== requested.id || current.interval?.id !== requested.interval?.id || current.interval?.status === 'generating') return false;
 if (current.interval?.videoUrl !== requested.interval?.videoUrl || current.interval?.videoPrompt !== requested.interval?.videoPrompt || current.actionSummary !== requested.actionSummary || current.cameraMovement !== requested.cameraMovement) return false;
 if (current.dialogue !== requested.dialogue || JSON.stringify(current.continuity) !== JSON.stringify(requested.continuity)) return false;
 return (['start','end'] as const).every(type => {
  const a = current.keyframes?.find(frame => frame.type === type);
  const b = requested.keyframes?.find(frame => frame.type === type);
  return a?.id === b?.id && a?.imageUrl === b?.imageUrl;
 });
}
/** Ignore late callbacks after the interval has been replaced or completed. */
export function isMatchingVideoSubmission(interval: VideoInterval | undefined, intervalId: string, submissionKey: string | undefined): boolean {
 return !!interval && interval.id === intervalId && interval.status === 'generating' && interval.submissionKey === submissionKey;
}
export function canUpdateFailedSubmission(interval: VideoInterval | undefined, intervalId: string, submissionKey: string | undefined, prepared: boolean): boolean {
 return prepared && isMatchingVideoSubmission(interval, intervalId, submissionKey);
}
/** Reconcile a server job without resubmitting or discarding the last playable version. */
export function recoverVideoJob(interval:VideoInterval,state:{status:string;resultAssetId?:string}):VideoInterval {
 if(interval.status!=='generating')return interval;
 if(state.status==='succeeded' && state.resultAssetId && /^[a-zA-Z0-9-]+$/.test(state.resultAssetId)) {
  const {pendingVideo,...rest}=interval;
  return {...rest,...pendingVideo,videoUrl:`/api/model-invocations/media-assets/${state.resultAssetId}/content`,status:'completed',submissionUncertain:false};
 }
 if(['failed','cancelled','expired'].includes(state.status)){const {pendingVideo,...rest}=interval;return {...rest,status:'failed',submissionUncertain:false}}
 return interval;
}
export function applyRecoveredVideoState(project: ProjectState, shotId: string, expected: VideoInterval, jobId: string, state: {status:string;resultAssetId?:string}): ProjectState {
 let changed = false;
 const shots = project.shots.map(shot => {
  const current = shot.interval;
  if (shot.id !== shotId || !isMatchingVideoSubmission(current, expected.id, expected.submissionKey) || (current!.jobId && current!.jobId !== jobId)) return shot;
  const known = current!.jobId === jobId && !current!.submissionUncertain ? current! : {...current!, jobId, submissionUncertain:false};
  const next = recoverVideoJob(known, state);
  if (next === current) return shot;
  changed = true;
  return reconcileShot(shot, {...shot, interval:next}, project.scriptData);
 });
 return changed ? {...project, shots} : project;
}
