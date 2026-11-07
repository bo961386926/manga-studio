import {describe,it,expect,vi} from 'vitest';
import {prepareProjectExit,loadFullProject,createAndOpenProject,loadStartupProject} from '../services/projectNavigation';
import type {ProjectState} from '../types';
const base={id:'p',shots:[],scriptData:null,isParsingScript:false} as unknown as ProjectState;
describe('safe project navigation',()=>{
 it('does not save a stale exit snapshot after the project changed',async()=>{
  const newer={...base,title:'newer'};const save=vi.fn();
  await expect(prepareProjectExit(base,save,()=>newer)).rejects.toThrow('项目发生变化');
  expect(save).not.toHaveBeenCalled();
 });
 it('does not allow exit if a newer edit arrives while saving',async()=>{
  let current=base;const save=vi.fn(async()=>{current={...base,title:'newer'}});
  await expect(prepareProjectExit(base,save,()=>current)).rejects.toThrow('项目发生变化');
 });
 it('does not exit or discard data when saving fails',async()=>{
  const save=vi.fn().mockRejectedValue(new Error('offline'));
  await expect(prepareProjectExit(base,save)).rejects.toThrow('offline');expect(save).toHaveBeenCalledWith(base);
 });
 it('does not exit while generation is active',async()=>{
  const save=vi.fn();const p={...base,shots:[{id:'1',keyframes:[{status:'generating'}]}]} as unknown as ProjectState;
  await expect(prepareProjectExit(p,save)).rejects.toThrow('任务');expect(save).not.toHaveBeenCalled();
 });
 it('refuses metadata fallback on load failure or incomplete payload',async()=>{
  await expect(loadFullProject('p',async()=>{throw new Error('offline')})).rejects.toThrow('offline');
  await expect(loadFullProject('p',async()=>({id:'p'} as ProjectState))).rejects.toThrow('完整');
 });
 it('returns a complete matching project',async()=>{await expect(loadFullProject('p',async()=>base)).resolves.toBe(base)});
 it('persists a new project before opening it',async()=>{
  const events:string[]=[];
  await createAndOpenProject(base,async project=>{events.push(`save:${project.id}`)},async project=>{events.push(`open:${project.id}`)});
  expect(events).toEqual(['save:p','open:p']);
 });
 it('does not open a new project when its initial save fails',async()=>{
  const open=vi.fn();
  await expect(createAndOpenProject(base,async()=>{throw new Error('offline')},open)).rejects.toThrow('offline');
  expect(open).not.toHaveBeenCalled();
 });
});

describe('startup project safety',()=>{
 it('opens an existing unfinished project without saving or replacing it',async()=>{
  const draft={...base,title:'我的草稿',rawScript:'独特的故事内容'};
  const save=vi.fn();
  const result=await loadStartupProject([{id:'p'}],async()=>draft,save,()=>({...base,id:'demo'}));
  expect(result).toEqual({...draft,stage:'canvas'});
  expect(save).not.toHaveBeenCalled();
 });
 it('creates a demo only when no project exists',async()=>{
  const demo={...base,id:'demo'};const save=vi.fn();
  expect(await loadStartupProject([],async()=>base,save,()=>demo)).toBe(demo);
  expect(save).toHaveBeenCalledWith(demo);
 });
});
