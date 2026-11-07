import {describe,it,expect,vi} from 'vitest';
import {saveScriptDraft} from '../components/StageScript/scriptDraft';

describe('script draft edits',()=>{
 it('updates both the visible editor and the current project, including empty drafts',()=>{
  const setLocal=vi.fn(); const updateProject=vi.fn();
  saveScriptDraft('新故事',setLocal,updateProject);
  saveScriptDraft('',setLocal,updateProject);
  expect(setLocal.mock.calls).toEqual([['新故事'],['']]);
  expect(updateProject.mock.calls).toEqual([[{rawScript:'新故事'}],[{rawScript:''}]]);
 });
});
