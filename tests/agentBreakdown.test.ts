import {describe,it,expect} from 'vitest';
import {parseBreakdown,createBreakdownProposal,applyBreakdown, canStoreBreakdown} from '../services/agentBreakdown';
import {createPlanSnapshot} from '../services/agentPlan';
import type {AgentPlan, ProjectState} from '../types';
const project={id:'p',title:'故事',rawScript:'主角在山谷',language:'中文',visualStyle:'动画',targetDuration:'60秒',shots:[],scriptData:null} as unknown as ProjectState;
const valid={title:'故事',genre:'奇幻',logline:'主角回家',characters:[{name:'小明',personality:'勇敢'}],scenes:[{location:'山谷',time:'晨',atmosphere:'安静'}],shots:[{sceneIndex:0,characterIndexes:[0],actionSummary:'走入山谷',cameraMovement:'推进',dialogue:'到了'}]};
describe('reviewable breakdown',()=>{
 it('rejects an asynchronously returned breakdown if the approved plan changed',()=>{
  const plan:AgentPlan={id:'plan-a',projectId:'p',sourceSnapshot:createPlanSnapshot(project),status:'approved',summary:'计划',steps:[],createdAt:0};
  const proposal=createBreakdownProposal({...project,agentPlan:plan},parseBreakdown(JSON.stringify(valid)),'模型');
  expect(proposal.planId).toBe('plan-a');
  expect(canStoreBreakdown({...project,agentPlan:plan},proposal,'plan-a')).toBe(true);
  expect(canStoreBreakdown({...project,agentPlan:{...plan,id:'plan-b'}},proposal,'plan-a')).toBe(false);
  expect(canStoreBreakdown({...project,agentPlan:{...plan,status:'proposed'}},proposal,'plan-a')).toBe(false);
 });
 it('validates references and builds immutable stable project structures',()=>{
  const result=parseBreakdown(JSON.stringify(valid));expect(result.characters[0].variations).toEqual([]);expect(result.shots[0].sceneId).toBe(result.scenes[0].id);expect(result.shots[0].characters).toEqual([result.characters[0].id]);expect(result.shots[0].keyframes).toEqual([]);
  expect(()=>parseBreakdown(JSON.stringify({...valid,shots:[{...valid.shots[0],sceneIndex:9}]}))).toThrow();
  expect(()=>parseBreakdown(JSON.stringify({...valid,shots:[{...valid.shots[0],characterIndexes:[10]}]}))).toThrow();
  expect(()=>parseBreakdown(JSON.stringify({...valid,shots:[{...valid.shots[0],sceneIndex:-1}]}))).toThrow();
  expect(parseBreakdown(JSON.stringify({...valid,shots:[{...valid.shots[0],characterIndexes:[0,0]}]})).shots[0].characters).toHaveLength(1);
 });
 it('only applies an approved proposal to the unchanged empty original project',()=>{
  const plan:AgentPlan={id:'plan-a',projectId:'p',sourceSnapshot:createPlanSnapshot(project),status:'approved',summary:'计划',steps:[],createdAt:0};
  const approved={...project,agentPlan:plan};
  const proposal=createBreakdownProposal(approved,parseBreakdown(JSON.stringify(valid)),'模型');
  expect(applyBreakdown({...project,id:'other'},proposal)).toBeNull();
  expect(applyBreakdown({...project,rawScript:'变更'},proposal)).toBeNull();
  expect(applyBreakdown({...project,shots:[{id:'existing'}] as any},proposal)).toBeNull();
  expect(applyBreakdown({...approved,agentPlan:{...plan,id:'other'}},proposal)).toBeNull();
  expect(applyBreakdown(project,proposal)).toBeNull();
  const updated=applyBreakdown(approved,proposal);expect(updated?.shots).toHaveLength(1);expect(updated?.scriptData?.characters).toHaveLength(1);expect(project.scriptData).toBeNull();
 });
 it('rejects incomplete outputs and oversized lists',()=>{
  expect(()=>parseBreakdown('{}')).toThrow();expect(()=>parseBreakdown(JSON.stringify({...valid,shots:Array(101).fill(valid.shots[0])}))).toThrow();
  expect(()=>parseBreakdown(' '.repeat(500001))).toThrow('模型返回的剧本拆解过长');
 });
});
