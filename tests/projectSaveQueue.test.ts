import {describe,it,expect,vi} from 'vitest';
import {createProjectSaveQueue,saveIfCurrent} from '../services/projectSaveQueue';
describe('project save ordering',()=>{
 it('does not enqueue a stale delayed autosave after a newer snapshot',async()=>{
  const old={revision:1},current={revision:2};const save=vi.fn(async()=>true);
  expect(await saveIfCurrent(old,()=>current,save)).toBe(false);
  expect(save).not.toHaveBeenCalled();
  expect(await saveIfCurrent(current,()=>current,save)).toBe(true);
  expect(save).toHaveBeenCalledOnce();
 });
 it('propagates a failed current save instead of reporting success',async()=>{
  const current={revision:1};
  await expect(saveIfCurrent(current,()=>current,async()=>{throw new Error('offline')})).rejects.toThrow('offline');
 });
 it('waits for earlier save before writing a newer snapshot',async()=>{
  let finish!:()=>void;const gate=new Promise<void>(r=>finish=r);const saved:string[]=[];
  const write=vi.fn(async (v:string)=>{if(v==='old')await gate;saved.push(v)});
  const queue=createProjectSaveQueue(write);const first=queue('old');const second=queue('new');
  await Promise.resolve();expect(write).toHaveBeenCalledTimes(1);finish();await Promise.all([first,second]);expect(saved).toEqual(['old','new']);
 });
 it('continues after a failed save',async()=>{
  const queue=createProjectSaveQueue(async (v:string)=>{if(v==='bad')throw new Error('offline');return v});
  await expect(queue('bad')).rejects.toThrow('offline');await expect(queue('good')).resolves.toBe('good');
 });
});
