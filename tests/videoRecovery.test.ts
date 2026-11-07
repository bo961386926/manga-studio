import {describe,it,expect} from 'vitest';
import {recoverVideoJob, isMatchingVideoSubmission, canStartVideoSubmission, canUpdateFailedSubmission, applyRecoveredVideoState} from '../services/videoRecovery';
import type {VideoInterval} from '../types';
const interval:VideoInterval={id:'v',startKeyframeId:'s',endKeyframeId:'',duration:4,motionStrength:5,videoUrl:'old',status:'generating',jobId:'job',pendingVideo:{duration:8,aspectRatio:'9:16',startKeyframeId:'s2',endKeyframeId:''}};
describe('video job recovery',()=>{
 it('applies recovery to the matching project shot and preserves unrelated edits',()=>{
  const active={...interval,submissionKey:'key-a'};
  const project={id:'p',title:'edited',shots:[{id:'shot',interval:active},{id:'other'}]} as any;
  const next=applyRecoveredVideoState(project,'shot',active,'job',{status:'succeeded',resultAssetId:'asset-1'});
  expect(next.title).toBe('edited');
  expect(next.shots[0]!.interval!.status).toBe('completed');
  expect(next.shots[1]).toBe(project.shots[1]);
  expect(applyRecoveredVideoState(next,'shot',active,'job',{status:'succeeded',resultAssetId:'asset-1'})).toBe(next);
  expect(applyRecoveredVideoState({...project,shots:[{id:'shot',interval:{...active,submissionKey:'new'}}]},'shot',active,'job',{status:'failed'}).shots[0]!.interval!.status).toBe('generating');
 });
 it('does not mark another unkeyed task failed if this attempt never prepared a submission',()=>{
  const active={...interval,submissionKey:undefined};
  expect(canUpdateFailedSubmission(active,'v',undefined,false)).toBe(false);
  expect(canUpdateFailedSubmission(active,'v',undefined,true)).toBe(true);
  expect(canUpdateFailedSubmission({...active,id:'other'},'v',undefined,true)).toBe(false);
 });
 it('rejects submission if the video interval changed during model resolution',()=>{
  const start={id:'frame',type:'start',imageUrl:'image'};
  const shot={id:'shot',keyframes:[start],interval:{...interval,status:'completed'}} as any;
  expect(canStartVideoSubmission(shot,shot)).toBe(true);
  expect(canStartVideoSubmission({...shot,interval:{...shot.interval,id:'replacement'}},shot)).toBe(false);
  expect(canStartVideoSubmission({...shot,interval:{...shot.interval,videoUrl:'new-result'}},shot)).toBe(false);
  expect(canStartVideoSubmission({...shot,interval:{...shot.interval,videoPrompt:'edited prompt'}},shot)).toBe(false);
  expect(canStartVideoSubmission({...shot,actionSummary:'new action'},shot)).toBe(false);
  expect(canStartVideoSubmission({...shot,cameraMovement:'pan'},shot)).toBe(false);
  expect(canStartVideoSubmission({...shot,dialogue:'新对白'},shot)).toBe(false);
  expect(canStartVideoSubmission({...shot,continuity:{constraints:'已停雨'}},shot)).toBe(false);
  expect(canStartVideoSubmission({...shot,interval:undefined},shot)).toBe(false);
  expect(canStartVideoSubmission({...shot,keyframes:[{...start,imageUrl:'changed'}]},shot)).toBe(false);
  expect(canStartVideoSubmission({...shot,interval:{...shot.interval,status:'generating'}},shot)).toBe(false);
 });
 it('accepts callbacks only for the still-active matching submission',()=>{
  const active={...interval,submissionKey:'key-a'};
  expect(isMatchingVideoSubmission(active,'v','key-a')).toBe(true);
  expect(isMatchingVideoSubmission({...active,submissionKey:'key-b'},'v','key-a')).toBe(false);
  expect(isMatchingVideoSubmission({...active,status:'completed'},'v','key-a')).toBe(false);
  expect(isMatchingVideoSubmission({...active,id:'other'},'v','key-a')).toBe(false);
  expect(isMatchingVideoSubmission(undefined,'v','key-a')).toBe(false);
 });
 it('keeps running and uncertain jobs without retry',()=>{expect(recoverVideoJob(interval,{status:'polling'})).toBe(interval);expect(recoverVideoJob(interval,{status:'submission_uncertain'})).toBe(interval)});
 it('restores result with submitted metadata',()=>{const v=recoverVideoJob(interval,{status:'succeeded',resultAssetId:'asset-1'});expect(v).toMatchObject({status:'completed',duration:8,aspectRatio:'9:16',startKeyframeId:'s2',videoUrl:'/api/model-invocations/media-assets/asset-1/content'});expect(v.pendingVideo).toBeUndefined()});
 it('does not replace selected video when a job fails',()=>{expect(recoverVideoJob(interval,{status:'failed'})).toMatchObject({status:'failed',videoUrl:'old',duration:4})});
 it('does not fabricate success when the asset is missing',()=>{expect(recoverVideoJob(interval,{status:'succeeded'})).toBe(interval)});
 it('does not turn an invalid asset identifier into a content URL',()=>{
  expect(recoverVideoJob(interval,{status:'succeeded',resultAssetId:'../other'})).toBe(interval);
 });
 it('clears uncertainty only after a terminal result',()=>{
  const uncertain={...interval,submissionUncertain:true};
  expect(recoverVideoJob(uncertain,{status:'polling'}).submissionUncertain).toBe(true);
  expect(recoverVideoJob(uncertain,{status:'failed'}).submissionUncertain).toBe(false);
  expect(recoverVideoJob(uncertain,{status:'succeeded',resultAssetId:'asset-1'}).submissionUncertain).toBe(false);
 });
});
