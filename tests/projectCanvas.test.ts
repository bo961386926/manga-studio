import { describe, expect, it } from 'vitest';
import { buildProjectCanvas, moveCanvasNode } from '../services/projectCanvas';
import type { ProjectState } from '../types';
const project = {id:'one', title:'故事', rawScript:'原文', shots:[{id:'s',sceneId:'scene',characters:['char','missing'],actionSummary:'动作',cameraMovement:'固定',keyframes:[]}],scriptData:{characters:[{id:'char',name:'主角',variations:[]}],scenes:[{id:'scene',location:'山谷'}]}} as unknown as ProjectState;
describe('project canvas', () => {
 it('derives nodes and only existing links from an old project', () => {
  const graph=buildProjectCanvas(project);
  expect(graph.nodes.map(n=>n.key)).toEqual(['script','character:char','scene:scene','shot:s']);
  expect(graph.edges).toHaveLength(4);
  expect(graph.edges).toEqual(expect.arrayContaining([{from:'script',to:'character:char'},{from:'script',to:'scene:scene'},{from:'character:char',to:'shot:s'},{from:'scene:scene',to:'shot:s'}]));
  expect(graph.nodes.find(n=>n.key==='shot:s')?.missing).toEqual(['角色 missing']);
 });
 it('persists a position without changing business data and restores it after reload', () => {
  const next=moveCanvasNode(project,'shot:s',{x:420,y:260});
  expect(next.shots).toBe(project.shots);
  expect(buildProjectCanvas(JSON.parse(JSON.stringify(next))).nodes.find(n=>n.key==='shot:s')?.position).toEqual({x:420,y:260});
  expect(project.canvasLayout).toBeUndefined();
 });
 it('ignores invalid positions and does not create links for deleted assets', () => {
  const moved=moveCanvasNode(project,'shot:s',{x:NaN,y:2});
  expect(moved).toBe(project);
  const changed={...project,scriptData:{...project.scriptData!,characters:[]}};
  const graph=buildProjectCanvas(changed);
  expect(graph.edges.some(e=>e.from==='character:char')).toBe(false);
  expect(graph.nodes.find(n=>n.key==='shot:s')?.missing).toContain('角色 char');
 });
 it('flags shots without an associated scene', () => {
  const next={...project,shots:[{...project.shots[0],sceneId:''}]};
  expect(buildProjectCanvas(next).nodes.find(n=>n.key==='shot:s')?.missing).toContain('未关联场景');
 });
 it('does not draw duplicate links for repeated character references', () => {
  const next={...project,shots:[{...project.shots[0],characters:['char','char']}]};
  expect(buildProjectCanvas(next).edges.filter(e=>e.from==='character:char'&&e.to==='shot:s')).toHaveLength(1);
 });
 it('falls back to default layout when stored coordinates are invalid', () => {
  const next={...project,canvasLayout:{'shot:s':{x:-10,y:Infinity}}};
  expect(buildProjectCanvas(next).nodes.find(n=>n.key==='shot:s')?.position).toEqual({x:940,y:80});
 });
});
