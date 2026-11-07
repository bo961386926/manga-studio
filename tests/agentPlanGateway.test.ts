import { describe,it,expect,vi,beforeEach } from 'vitest';
vi.mock('../services/gatewayModels',()=>({getPreferredGatewayModel:vi.fn()}));
vi.mock('../services/modelGatewayClient',()=>({invokeChat:vi.fn(),makeIdempotencyKey:vi.fn(()=> 'unique')}));
import {getPreferredGatewayModel} from '../services/gatewayModels';
import {invokeChat} from '../services/modelGatewayClient';
import {requestAgentPlan} from '../services/agentPlan';
import type {ProjectState} from '../types';
const project={id:'p1',title:'故事',rawScript:'正文',targetDuration:'60秒',shots:[],scriptData:null} as unknown as ProjectState;
describe('agent plan gateway',()=>{
 beforeEach(()=>{vi.clearAllMocks();vi.mocked(getPreferredGatewayModel).mockResolvedValue({id:'model',name:'模型'} as any)});
 it('makes a single text invocation, returns reviewable proposal and leaves project unchanged',async()=>{
  vi.mocked(invokeChat).mockResolvedValue({schemaVersion:1,kind:'chat',responseFormat:'json',content:JSON.stringify({summary:'摘要',steps:[{title:'角色',description:'设计角色'}]})});
  const original=JSON.stringify(project);const plan=await requestAgentPlan(project,'先做分镜');
  expect(plan).toMatchObject({projectId:'p1',status:'proposed',model:'模型'});expect(JSON.stringify(project)).toBe(original);
  expect(invokeChat).toHaveBeenCalledTimes(1);expect(vi.mocked(invokeChat).mock.calls[0][1].responseFormat).toBe('json');
 });
 it('fails before calling the model when there is no story or no model',async()=>{
  await expect(requestAgentPlan({...project,rawScript:''},'')).rejects.toThrow('输入故事');expect(invokeChat).not.toHaveBeenCalled();
  vi.mocked(getPreferredGatewayModel).mockResolvedValue(null);await expect(requestAgentPlan(project,'')).rejects.toThrow('文字模型');expect(invokeChat).not.toHaveBeenCalled();
 });
});
