import {describe,it,expect,vi} from 'vitest';
vi.mock('../services/gatewayModels',()=>({getPreferredGatewayModel:vi.fn()}));
vi.mock('../services/modelGatewayClient',()=>({invokeChat:vi.fn(),makeIdempotencyKey:vi.fn((x:string)=>x+Math.random())}));
import {getPreferredGatewayModel} from '../services/gatewayModels';import {invokeChat} from '../services/modelGatewayClient';import {requestBreakdown} from '../services/agentBreakdown';import {createPlanSnapshot} from '../services/agentPlan';import type {ProjectState} from '../types';
const p={id:'p',title:'故事',rawScript:'内容',shots:[],scriptData:null} as unknown as ProjectState;
describe('agent breakdown gateway',()=>{
 it('uses the confirmed plan as context and rejects an unconfirmed plan',async()=>{
  vi.clearAllMocks();
  vi.mocked(getPreferredGatewayModel).mockResolvedValue({id:'m',name:'模型'} as any);
  vi.mocked(invokeChat).mockResolvedValue({schemaVersion:1,kind:'chat',responseFormat:'json',content:JSON.stringify({title:'t',logline:'l',characters:[],scenes:[{location:'山'}],shots:[{sceneIndex:0,characterIndexes:[],actionSummary:'走'}]})});
  const plan={id:'plan',projectId:p.id,sourceSnapshot:createPlanSnapshot(p),status:'approved' as const,summary:'突出水墨风格',steps:[{title:'场景',description:'山谷用留白'}],createdAt:0};
  await requestBreakdown({...p,agentPlan:plan});
  expect(vi.mocked(invokeChat).mock.calls[0][1].prompt).toContain('突出水墨风格');
  expect(vi.mocked(invokeChat).mock.calls[0][1].prompt).toContain('山谷用留白');
  vi.clearAllMocks();
  await expect(requestBreakdown({...p,agentPlan:{...plan,status:'proposed'}})).rejects.toThrow('确认');
  expect(invokeChat).not.toHaveBeenCalled();
 });
 it('submits exactly one text request and returns a proposal without changing the project',async()=>{vi.clearAllMocks();vi.mocked(getPreferredGatewayModel).mockResolvedValue({id:'m',name:'模型'} as any);vi.mocked(invokeChat).mockResolvedValue({schemaVersion:1,kind:'chat',responseFormat:'json',content:JSON.stringify({title:'t',logline:'l',characters:[],scenes:[{location:'山'}],shots:[{sceneIndex:0,characterIndexes:[],actionSummary:'走'}]})});const input={...p,agentPlan:{id:'plan',projectId:p.id,sourceSnapshot:createPlanSnapshot(p),status:'approved' as const,summary:'计划',steps:[],createdAt:0}};const before=JSON.stringify(input);const result=await requestBreakdown(input);expect(result.shots).toHaveLength(1);expect(JSON.stringify(input)).toBe(before);expect(invokeChat).toHaveBeenCalledTimes(1)});
 it('refuses projects containing existing content before invoking the model',async()=>{vi.clearAllMocks();await expect(requestBreakdown({...p,shots:[{id:'x'}] as any})).rejects.toThrow('已有');expect(invokeChat).not.toHaveBeenCalled()});
});
