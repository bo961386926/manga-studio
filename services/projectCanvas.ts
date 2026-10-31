import type { ProjectState } from '../types';
export type CanvasKind = 'script' | 'character' | 'scene' | 'shot';
export type CanvasNode = {key:string; kind:CanvasKind; title:string; description:string; image?:string; position:{x:number;y:number}; missing:string[]};
export type CanvasEdge = {from:string;to:string};
export const NODE_WIDTH=216;
export const NODE_HEIGHT=150;
export function buildProjectCanvas(project:ProjectState): {nodes:CanvasNode[];edges:CanvasEdge[]} {
 const nodes:CanvasNode[]=[]; const edges:CanvasEdge[]=[];
 const add=(key:string,kind:CanvasKind,title:string,description:string,image:string|undefined,column:number,index:number,missing:string[]=[] )=>{
  const stored=project.canvasLayout?.[key]; const position=stored && Number.isFinite(stored.x)&&Number.isFinite(stored.y)&&stored.x>=0&&stored.y>=0?stored:{x:40+column*300,y:80+index*190};
  nodes.push({key,kind,title,description,image,position,missing});
 };
 add('script','script','剧本',project.rawScript?.trim() || '尚未输入故事',undefined,0,0);
 const characters=project.scriptData?.characters || [], scenes=project.scriptData?.scenes || [];
 characters.forEach((c,i)=>{const key=`character:${c.id}`;add(key,'character',c.name||'未命名角色',c.visualPrompt||c.personality||'角色设定',c.referenceImage,1,i);edges.push({from:'script',to:key})});
 scenes.forEach((c,i)=>{const key=`scene:${c.id}`;add(key,'scene',c.location||'未命名场景',[c.time,c.atmosphere].filter(Boolean).join(' · '),c.referenceImage,2,i);edges.push({from:'script',to:key})});
 (project.shots||[]).forEach((shot,i)=>{const key=`shot:${shot.id}`,missing:string[]=[];const scene=scenes.find(c=>String(c.id)===String(shot.sceneId));if(scene)edges.push({from:`scene:${scene.id}`,to:key});else missing.push(shot.sceneId ? `场景 ${shot.sceneId}` : '未关联场景');const ids=Array.isArray(shot.characters)?shot.characters:typeof shot.characters==='string'?(shot.characters as string).split(',').map(s=>s.trim()).filter(Boolean):[];[...new Set(ids)].forEach(id=>{const character=characters.find(c=>String(c.id)===String(id));if(character)edges.push({from:`character:${character.id}`,to:key});else missing.push(`角色 ${id}`)});add(key,'shot',`镜头 ${i+1}`,shot.actionSummary||'未填写动作',shot.keyframes?.find(k=>k.type==='start')?.imageUrl,3,i,missing)});
 return {nodes,edges};
}
export function moveCanvasNode(project:ProjectState,key:string,position:{x:number;y:number}):ProjectState {
 if(!Number.isFinite(position.x)||!Number.isFinite(position.y)||position.x<0||position.y<0||!buildProjectCanvas(project).nodes.some(n=>n.key===key))return project;
 return {...project,canvasLayout:{...project.canvasLayout,[key]:{x:Math.round(position.x),y:Math.round(position.y)}}};
}
