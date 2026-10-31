import React, { useState } from 'react';
import { Check, GitBranch, History } from 'lucide-react';
import type { Shot, ShotVersionKind, ProjectState } from '../../types';
import { reconcileShot, shotStatus } from '../../services/shotVersions';
import GenerationCost from './GenerationCost';

const names = {start:'起始帧', end:'结束帧', video:'视频'};
export default function VersionPanel({shot, scriptData, onSelect, records = false}: {shot:Shot; scriptData?:ProjectState['scriptData']; onSelect:(id:string)=>void; records?:boolean}) {
  const [kind,setKind] = useState<ShotVersionKind>('start');
  const [compare,setCompare] = useState<string[]>([]);
  const hydrated = reconcileShot(shot,shot,scriptData,0);
  const versions = (hydrated.versions || []).filter(v => v.kind === kind);
  const currentUrl = kind === 'video' ? shot.interval?.videoUrl : shot.keyframes?.find(k => k.type === kind)?.imageUrl;
  const busy = shotStatus(shot) === 'generating';
  const shown = compare.length ? versions.filter(v => compare.includes(v.id)) : versions.slice(-2);
  return <section className="space-y-5">
    <div className="flex items-center gap-2 text-white"><History size={18} className="text-cyan-300"/><h4 className="font-semibold">{records ? '生成素材记录' : '镜头版本'}</h4></div>
    <p className="text-sm leading-6 text-slate-300">{records ? '查看当次生成使用的素材。旧项目缺失的信息会标注为未知。' : '每次生成保留已有成果。选择最多两个版本进行对比，选用后同步到预览与导出。'}</p>
    <div className="flex gap-2" role="group" aria-label="版本类型">{Object.entries(names).map(([value,label]) => <button key={value} onClick={() => {setKind(value as ShotVersionKind);setCompare([]);}} aria-pressed={kind===value} className={`min-h-11 px-4 rounded-lg text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 ${kind===value ? 'bg-cyan-300 text-slate-950' : 'bg-white/5 text-slate-200'}`}>{label}</button>)}</div>
    {!versions.length && <div className="rounded-xl border border-dashed border-white/20 p-8 text-center text-slate-300 text-sm">尚无{names[kind]}版本，完成生成或上传后会保存在这里。</div>}
    {versions.length > 0 && <>
      <div className="flex flex-wrap gap-2">{versions.map((v,i) => <button key={v.id} aria-pressed={compare.includes(v.id)} onClick={() => setCompare(ids => ids.includes(v.id) ? ids.filter(id=>id!==v.id) : [...ids.slice(-1),v.id])} className={`min-h-11 px-3 rounded-lg border text-sm focus-visible:outline focus-visible:outline-cyan-300 ${compare.includes(v.id) ? 'border-cyan-300 text-cyan-200' : 'border-white/15 text-slate-300'}`}>版本 {i+1}{v.url===currentUrl ? ' · 当前' : ''}</button>)}</div>
      <div className="grid grid-cols-1 2xl:grid-cols-2 gap-4">{shown.map(v => <article key={v.id} className="min-w-0 rounded-xl border border-white/15 bg-slate-900 overflow-hidden">
        <div className="aspect-video bg-black flex items-center justify-center">{kind === 'video' ? <video key={v.url} src={v.url} controls preload="metadata" className="w-full h-full" aria-label="候选视频"/> : <img src={v.url} alt={`${names[kind]}候选`} className="w-full h-full object-contain" loading="lazy"/>}</div>
        <div className="p-4 space-y-3">
          <div className="flex justify-between gap-2 text-sm text-white"><strong>版本 {versions.indexOf(v)+1}</strong><span className="text-slate-300">{v.createdAt ? new Date(v.createdAt).toLocaleString() : '历史素材'}</span></div>
          <p className="text-xs text-slate-300">模型：{v.model || '未知'}{v.interval && ` · ${v.interval.duration} 秒 · ${v.interval.aspectRatio || '比例未知'}`}</p>
          <details open={records}><summary className="cursor-pointer min-h-11 flex items-center text-sm text-slate-200">提示词与素材来源</summary>
            <p className="text-sm text-slate-300 leading-6 whitespace-pre-wrap break-words max-h-48 overflow-auto">{v.prompt || '未记录提示词'}</p>
            {v.inputs ? <div className="mt-3 space-y-2 text-xs text-slate-300"><p><GitBranch size={14} className="inline mr-1"/>场景：{v.inputs.sceneName || v.inputs.sceneId}</p><p>角色：{v.inputs.characters.map(c=>c.name||c.id).join('、') || '无'}</p>{v.inputs.sceneId !== shot.sceneId && <p className="text-amber-300">当前场景已变更；此版本仍使用原素材。</p>}<div className="grid grid-cols-2 gap-2">{v.inputs.references.map((ref,i)=><figure key={i}><img src={ref.url} alt={ref.label} className="w-full h-24 object-contain bg-black rounded" loading="lazy"/><figcaption className="mt-1">{ref.label}</figcaption></figure>)}</div></div> : <p className="text-xs text-slate-400 mt-2">历史素材未记录生成输入</p>}
          </details>
          {kind==='video' && v.interval?.jobId && <GenerationCost jobId={v.interval.jobId}/>}
          <button disabled={busy || v.url===currentUrl} onClick={()=>onSelect(v.id)} className="min-h-11 w-full rounded-lg bg-cyan-300 text-slate-950 text-sm font-semibold disabled:bg-white/10 disabled:text-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">{v.url===currentUrl ? <><Check size={16} className="inline mr-1"/>{kind==='video' ? '已用于成片' : '当前使用'}</> : kind==='video' ? '用于成片' : '使用此关键帧'}</button>
        </div>
      </article>)}</div>
      {busy && <p className="text-sm text-amber-300">生成期间可以查看和对比，完成后可切换版本。</p>}
    </>}
  </section>;
}
