import { describe, expect, it } from 'vitest';
import { createPlanSnapshot, parseAgentPlan, approveAgentPlan, rejectAgentPlan, updateAgentPlan } from '../services/agentPlan';
import type {ProjectState} from '../types';
const project={id:'one',rawScript:'一个故事',title:'甲',shots:[],scriptData:null} as unknown as ProjectState;
describe('reviewable agent plan',()=>{
 it('validates model response and retains no executable instructions',()=>{
  const result=parseAgentPlan(JSON.stringify({summary:'制作一集',steps:[{title:'分析剧本',description:'提取人物',tool:'deleteAll'},{title:'分镜',description:'分解镜头'}]}));
  expect(result).toEqual({summary:'制作一集',steps:[{title:'分析剧本',description:'提取人物'},{title:'分镜',description:'分解镜头'}]});
  expect(()=>parseAgentPlan('{"summary":"x","steps":[]}')).toThrow();
  expect(()=>parseAgentPlan('{"summary":"x","steps":[{"title":42}]}')).toThrow();
 });
 it('approves only the original project with unchanged source and a pending plan',()=>{
  const snapshot=createPlanSnapshot(project);
  const plan={id:'p',projectId:'one',sourceSnapshot:snapshot,summary:'计划',steps:[{title:'步骤',description:'说明'}],status:'proposed' as const,createdAt:1};
  const withPlan={...project,agentPlan:plan};
  expect(approveAgentPlan({...withPlan,id:'other'})).toBeNull();
  expect(approveAgentPlan({...withPlan,rawScript:'已改'})).toBeNull();
  expect(approveAgentPlan({...withPlan,agentPlan:{...plan,status:'approved'}})).toBeNull();
  const approved=approveAgentPlan(withPlan);
  expect(approved?.agentPlan?.status).toBe('approved');
  expect(approved?.shots).toBe(project.shots);
 });
 it('bounds plan sizes to avoid excessive or invalid model output',()=>{
  expect(()=>parseAgentPlan(' '.repeat(100001))).toThrow('模型返回的计划过长');
  expect(()=>parseAgentPlan(JSON.stringify({summary:'x'.repeat(3001),steps:[{title:'x',description:'y'}]}))).toThrow();
  expect(()=>parseAgentPlan(JSON.stringify({summary:'a',steps:Array(21).fill({title:'x',description:'y'})}))).toThrow();
 });
 it('keeps optional prerequisites, write scope and blockers when the model provides them',()=>{
  const result=parseAgentPlan(JSON.stringify({summary:'制作',blockers:['尚未配置视频模型'],steps:[{title:'分镜',description:'拆分镜头',prerequisites:['确认剧本'],writeScope:'镜头列表'}]}));
  expect(result.blockers).toEqual(['尚未配置视频模型']);
  expect(result.steps[0]).toEqual({title:'分镜',description:'拆分镜头',prerequisites:['确认剧本'],writeScope:'镜头列表'});
 });
 it('edits or rejects only the current proposed plan without touching project content',()=>{
  const snapshot=createPlanSnapshot(project);
  const plan={id:'p',projectId:'one',sourceSnapshot:snapshot,summary:'计划',steps:[{title:'步骤',description:'说明'}],status:'proposed' as const,createdAt:1};
  const withPlan={...project,agentPlan:plan};
  const edited=updateAgentPlan(withPlan,'新计划',[{title:'新步骤',description:'新说明'}]);
  expect(edited?.agentPlan).toMatchObject({summary:'新计划',steps:[{title:'新步骤',description:'新说明'}],status:'proposed'});
  expect(edited?.shots).toBe(project.shots);
  expect(updateAgentPlan({...withPlan,rawScript:'已改'},'x',[{title:'x',description:'y'}])).toBeNull();
  expect(updateAgentPlan({...withPlan,agentPlan:{...plan,status:'approved'}},'x',[{title:'x',description:'y'}])).toBeNull();
  const rejected=rejectAgentPlan(withPlan);
  expect(rejected?.agentPlan?.status).toBe('rejected');
  expect(rejected?.scriptData).toBe(project.scriptData);
  expect(rejected?.shots).toBe(project.shots);
  expect(rejectAgentPlan({...withPlan,agentPlan:{...plan,status:'approved'}})).toBeNull();
 });
});
