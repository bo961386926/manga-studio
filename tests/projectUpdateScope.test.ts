import { describe, expect, it } from 'vitest';
import { updateForProject, commitProjectUpdate } from '../services/projectUpdateScope';
import type { ProjectState } from '../types';
const p = (id:string) => ({id,title:id,shots:[{id:'shot-1'}]}) as ProjectState;
describe('asynchronous project updates', () => {
 it('retains a pending edit when a submission snapshot is created before React renders', () => {
   const ref={current:p('A') as ProjectState | null};
   const renders: (ProjectState | null)[]=[];
   const publish=(next: ProjectState | null)=>renders.push(next);
   commitProjectUpdate(ref,publish,updateForProject('A',{title:'edited'}));
   const snapshot=commitProjectUpdate(ref,publish,updateForProject('A',prev=>({...prev,stage:'director'})));
   expect(snapshot?.title).toBe('edited');
   expect(snapshot?.stage).toBe('director');
   expect(renders.at(-1)).toBe(snapshot);
 });
 it('ignores stale callbacks after a synchronous project change', () => {
   const ref={current:p('B') as ProjectState | null};
   const renders: (ProjectState | null)[]=[];
   commitProjectUpdate(ref,next=>renders.push(next),updateForProject('A',{title:'stale'}));
   expect(ref.current?.title).toBe('B');
   expect(renders).toHaveLength(0);
 });
 it('ignores a completed operation after the user opens another project', () => {
   const current=p('B');
   const callback=updateForProject('A', previous=>({...previous,title:'from A'}));
   expect(callback(current)).toBe(current);
 });
 it('updates the intended project with fresh state', () => {
   const current=p('A');
   expect(updateForProject('A', previous=>({...previous,title:previous.title+' updated'}))(current)?.title).toBe('A updated');
 });
 it('does not resurrect a closed project or apply stale partial updates to another', () => {
   const update=updateForProject('A',{title:'stale'});
   expect(update(null)).toBeNull();
   const other=p('B'); expect(update(other)).toBe(other);
 });
});
