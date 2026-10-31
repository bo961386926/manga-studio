import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import type { ProjectState } from '../types';
import CanvasAgent from './CanvasAgent';
import { buildProjectCanvas, moveCanvasNode, NODE_WIDTH, NODE_HEIGHT, type CanvasNode } from '../services/projectCanvas';

type Stage = 'script' | 'assets' | 'director';
interface Props { project:ProjectState; updateProject:(update:(p:ProjectState)=>ProjectState)=>void; onOpen:(stage:Stage, node?:CanvasNode)=>void; }
const labels = {script:'故事',character:'角色',scene:'场景',shot:'镜头'};
const destination = (node:CanvasNode):Stage => node.kind==='script'?'script':node.kind==='shot'?'director':'assets';
export default function ProjectCanvas({project,updateProject,onOpen}:Props) {
 const graph=useMemo(()=>buildProjectCanvas(project),[project]);
 const [selected,setSelected]=useState<string|null>(null); const [zoom,setZoom]=useState(1);
 const drag=useRef<{key:string;startX:number;startY:number;origin:{x:number;y:number};moved:boolean}|null>(null);
 const [preview,setPreview]=useState<{key:string;position:{x:number;y:number}}|null>(null);
 const nodes=graph.nodes.map(node=>preview?.key===node.key?{...node,position:preview.position}:node);
 const byKey=new Map(nodes.map(node=>[node.key,node]));
 const width=Math.max(1300,...nodes.map(n=>n.position.x+NODE_WIDTH+80));
 const height=Math.max(700,...nodes.map(n=>n.position.y+NODE_HEIGHT+80));
 const openNode=selected ? byKey.get(selected) : undefined;
 const move=(key:string,position:{x:number;y:number})=>updateProject(p=>moveCanvasNode(p,key,position));
 const onPointerDown=(event:React.PointerEvent<HTMLDivElement>,node:CanvasNode)=>{if(event.button!==0)return; event.currentTarget.setPointerCapture(event.pointerId); drag.current={key:node.key,startX:event.clientX,startY:event.clientY,origin:node.position,moved:false};};
 const onPointerMove=(event:React.PointerEvent<HTMLDivElement>)=>{const d=drag.current;if(!d)return;const dx=(event.clientX-d.startX)/zoom,dy=(event.clientY-d.startY)/zoom;if(Math.abs(dx)+Math.abs(dy)<4&&!d.moved)return;d.moved=true;setPreview({key:d.key,position:{x:Math.max(0,d.origin.x+dx),y:Math.max(0,d.origin.y+dy)}})};
 const onPointerUp=(event:React.PointerEvent<HTMLDivElement>)=>{const d=drag.current;if(!d)return;if(d.moved){const dx=(event.clientX-d.startX)/zoom,dy=(event.clientY-d.startY)/zoom;move(d.key,{x:Math.max(0,d.origin.x+dx),y:Math.max(0,d.origin.y+dy)})}else setSelected(d.key);drag.current=null;setPreview(null)};
 return <div className="relative h-full flex flex-col bg-slate-950 text-slate-100">
  <header className="shrink-0 border-b border-white/10 px-6 py-4 flex flex-wrap gap-3 items-center justify-between"><div><h2 className="text-lg font-semibold">项目画布 <span className="text-xs text-cyan-200/70 ml-2">V2 · 基础版</span></h2><p className="text-sm text-slate-300 mt-1">查看项目素材的真实引用关系，拖动卡片调整布局。</p></div><div className="flex gap-2 items-center"><button onClick={()=>setZoom(v=>Math.max(.5,Math.round((v-.1)*10)/10))} className="p-2 rounded-lg bg-white/10" aria-label="缩小画布"><ZoomOut size={18}/></button><span className="text-sm w-12 text-center">{Math.round(zoom*100)}%</span><button onClick={()=>setZoom(v=>Math.min(1.5,Math.round((v+.1)*10)/10))} className="p-2 rounded-lg bg-white/10" aria-label="放大画布"><ZoomIn size={18}/></button><button onClick={()=>setZoom(1)} className="p-2 rounded-lg bg-white/10" aria-label="重置画布缩放"><RotateCcw size={18}/></button></div></header>
  <div className="flex flex-1 min-h-0"><div className="relative flex-1 overflow-auto" style={{backgroundImage:'radial-gradient(#344555 1px, transparent 1px)',backgroundSize:'20px 20px'}}>
   <div style={{width:width*zoom,height:height*zoom,position:'relative'}}><div style={{width,height,transform:`scale(${zoom})`,transformOrigin:'top left',position:'relative'}}>
    <svg width={width} height={height} className="absolute inset-0 pointer-events-none" aria-hidden="true">{graph.edges.map((edge,i)=>{const a=byKey.get(edge.from),b=byKey.get(edge.to);if(!a||!b)return null;const x1=a.position.x+NODE_WIDTH,y1=a.position.y+NODE_HEIGHT/2,x2=b.position.x,y2=b.position.y+NODE_HEIGHT/2,mid=(x1+x2)/2;return <path key={`${edge.from}-${edge.to}-${i}`} d={`M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`} fill="none" stroke="#70a6a3" strokeWidth="2" opacity=".7"/>})}</svg>
    {nodes.map(node=><div key={node.key} role="button" tabIndex={0} aria-label={`${labels[node.kind]}：${node.title}。回车查看，方向键移动`} onPointerDown={e=>onPointerDown(e,node)} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={()=>{drag.current=null;setPreview(null)}} onLostPointerCapture={()=>{drag.current=null;setPreview(null)}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(node.key)}const delta:Record<string,[number,number]>={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,-10],ArrowDown:[0,10]};if(delta[e.key]){e.preventDefault();move(node.key,{x:Math.max(0,node.position.x+delta[e.key][0]),y:Math.max(0,node.position.y+delta[e.key][1])})}}} style={{position:'absolute',left:node.position.x,top:node.position.y,width:NODE_WIDTH,height:NODE_HEIGHT,touchAction:'none'}} className={`cursor-grab active:cursor-grabbing rounded-xl overflow-hidden border bg-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 ${selected===node.key?'border-cyan-300':'border-slate-600'}`}>
     <div className="px-3 py-2 border-b border-white/10 flex justify-between text-xs"><span className="font-semibold text-cyan-100">{labels[node.kind]} · {node.title}</span>{node.missing.length>0&&<span className="text-amber-200">缺少引用</span>}</div>
     {node.image ? <img src={node.image} alt={`${node.title}参考图`} draggable={false} className="w-full h-[70px] object-cover"/> : <p className="px-3 py-3 text-xs text-slate-300 line-clamp-3">{node.description}</p>}
     <div className="absolute bottom-0 px-3 py-2 text-xs text-slate-300">点击查看 · 可拖动</div>
    </div>)}
   </div></div>
  </div>
  <CanvasAgent key={project.id} project={project} updateProject={updateProject} /></div>
  {openNode&&<aside className="absolute right-4 top-24 w-72 max-w-[calc(100%-2rem)] rounded-xl border border-cyan-200/30 bg-slate-900 p-4 shadow-xl"><div className="flex items-start justify-between gap-3"><div><span className="text-xs text-cyan-200">{labels[openNode.kind]}</span><h3 className="font-semibold mt-1">{openNode.title}</h3></div><button onClick={()=>setSelected(null)} aria-label="关闭详情" className="p-2 text-slate-300">✕</button></div><p className="text-sm text-slate-300 mt-3 whitespace-pre-wrap break-words max-h-44 overflow-auto">{openNode.description}</p>{openNode.missing.length>0&&<p className="text-sm text-amber-200 mt-3">待处理：{openNode.missing.join('、')}</p>}<button onClick={()=>onOpen(destination(openNode),openNode)} className="mt-4 w-full rounded-lg bg-cyan-200 text-slate-950 px-4 py-3 text-sm font-semibold flex justify-center items-center gap-2">进入{openNode.kind==='script'?'剧情创作':openNode.kind==='shot'?'AI工作台':'场景角色'} <ArrowRight size={16}/></button><p className="text-xs text-slate-400 mt-2">进入对应编辑页面后，可继续选择具体素材。</p></aside>}
 </div>;
}
