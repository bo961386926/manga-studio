import React, { useRef, useState } from 'react';
import type { ProjectState } from '../types';
import { approveAgentPlan, createPlanSnapshot, rejectAgentPlan, requestAgentPlan, updateAgentPlan } from '../services/agentPlan';
import { applyBreakdown, canStoreBreakdown, requestBreakdown } from '../services/agentBreakdown';
import { applyRevision, canStoreRevision, previewRevision, requestProjectRevision } from '../services/agentRevision';

interface Props { project: ProjectState; updateProject: (update: (p: ProjectState) => ProjectState) => void }
type LoadingAction = 'plan' | 'breakdown' | 'revision';

export default function CanvasAgent({ project, updateProject }: Props) {
  const [instruction, setInstruction] = useState('请先整理角色、场景和分镜，再规划视频制作与交付。');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [loadingAction, setLoadingAction] = useState<LoadingAction | null>(null);
  const [editing, setEditing] = useState(false);
  const [draftSummary, setDraftSummary] = useState('');
  const [draftSteps, setDraftSteps] = useState<{ title: string; description: string; prerequisites?: string[]; writeScope?: string }[]>([]);
  const requestLock = useRef(false);
  const latestProject = useRef(project);
  latestProject.current = project;

  const plan = project.agentPlan;
  const stale = !!plan && plan.sourceSnapshot !== createPlanSnapshot(project);
  const proposal = project.agentBreakdown;
  const revision = project.agentRevision;
  const revisionPreview = revision ? previewRevision(project, revision) : null;
  const applicable = !!proposal?.planId && canStoreBreakdown(project, proposal, proposal.planId);
  const hasContent = !!project.scriptData || project.shots.length > 0;
  const canStartRevision = !!plan && plan.status === 'approved' && !stale && !proposal && !revision;

  const generate = async () => {
    if (requestLock.current) return;
    requestLock.current = true;
    setLoading(true);
    setLoadingAction('plan');
    setError('');
    try {
      const nextPlan = await requestAgentPlan(project, instruction);
      const current = latestProject.current;
      if (current.id !== nextPlan.projectId || createPlanSnapshot(current) !== nextPlan.sourceSnapshot) {
        setError('项目内容已变化，本次计划未保存，请重新生成。');
        return;
      }
      updateProject(value => value.id === nextPlan.projectId && createPlanSnapshot(value) === nextPlan.sourceSnapshot
        ? { ...value, agentPlan: nextPlan, agentBreakdown: undefined, agentRevision: undefined }
        : value);
    } catch (e) {
      setError(e instanceof Error ? e.message : '计划生成失败');
    } finally {
      requestLock.current = false;
      setLoading(false);
      setLoadingAction(null);
    }
  };

  const approve = () => {
    if (stale) {
      setError('项目内容已变化，请重新生成计划后确认');
      return;
    }
    updateProject(current => approveAgentPlan(current) || current);
  };

  const reject = () => {
    if (!plan || !window.confirm('拒绝后不会执行该计划，项目内容保持不变。确定拒绝？')) return;
    updateProject(current => rejectAgentPlan(current) || current);
  };

  const startEdit = () => {
    if (!plan) return;
    setDraftSummary(plan.summary);
    setDraftSteps(plan.steps.map(step => ({ ...step })));
    setEditing(true);
    setError('');
  };

  const saveEdit = () => {
    const next = updateAgentPlan(project, draftSummary, draftSteps);
    if (!next) {
      setError('计划已变化或不可编辑，请重新生成后再修改。');
      return;
    }
    updateProject(current => updateAgentPlan(current, draftSummary, draftSteps) || current);
    setEditing(false);
  };

  const buildBreakdown = async () => {
    if (requestLock.current || !plan || plan.status !== 'approved' || stale) return;
    const planId = plan.id;
    requestLock.current = true;
    setLoading(true);
    setLoadingAction('breakdown');
    setError('');
    try {
      const result = await requestBreakdown(project);
      const current = latestProject.current;
      if (!canStoreBreakdown(current, result, planId)) {
        setError('项目或已确认计划发生变化，本次拆解未保存，请重新检查。');
        return;
      }
      updateProject(value => canStoreBreakdown(value, result, planId) ? { ...value, agentBreakdown: result } : value);
    } catch (e) {
      setError(e instanceof Error ? e.message : '拆解失败');
    } finally {
      requestLock.current = false;
      setLoading(false);
      setLoadingAction(null);
    }
  };

  const applyCandidate = () => {
    if (!proposal) return;
    if (!proposal.planId || !canStoreBreakdown(project, proposal, proposal.planId)) {
      setError('候选不属于当前已确认计划或项目内容已变化，请丢弃后重新生成。');
      return;
    }
    updateProject(current => applyBreakdown(current, proposal) || current);
  };

  const buildRevision = async () => {
    if (requestLock.current || !plan || plan.status !== 'approved' || stale) return;
    const planId = plan.id;
    requestLock.current = true;
    setLoading(true);
    setLoadingAction('revision');
    setError('');
    try {
      const result = await requestProjectRevision(project, instruction);
      const current = latestProject.current;
      if (!canStoreRevision(current, result, planId)) {
        setError('项目或已确认计划发生变化，本次修改候选未保存，请重新生成。');
        return;
      }
      updateProject(value => canStoreRevision(value, result, planId) ? { ...value, agentRevision: result } : value);
    } catch (e) {
      setError(e instanceof Error ? e.message : '修改候选生成失败');
    } finally {
      requestLock.current = false;
      setLoading(false);
      setLoadingAction(null);
    }
  };

  const applyRevisionCandidate = () => {
    if (!revision) return;
    if (!revisionPreview) {
      setError('候选与当前计划或项目内容不匹配，请丢弃后重新生成。');
      return;
    }
    updateProject(current => applyRevision(current, revision) || current);
  };

  const statusLabel = plan?.status === 'approved' ? '已确认' : plan?.status === 'rejected' ? '已拒绝' : '待确认';

  return <aside className="w-80 shrink-0 border-l border-white/10 bg-slate-900 flex flex-col min-h-0" aria-label="漫剧制作计划">
    <div className="p-4 border-b border-white/10">
      <h3 className="font-semibold text-slate-100">漫剧制作助手</h3>
      <p className="text-xs text-slate-300 mt-1">生成供你审核的计划，不会自动修改项目。</p>
    </div>
    <div className="p-4 overflow-y-auto flex-1 space-y-4">
      {plan ? <div className="rounded-xl border border-white/15 p-3">
        <div className="flex justify-between gap-2 items-center">
          <h4 className="text-sm font-semibold">制作计划</h4>
          <span className={`text-xs ${plan.status === 'rejected' ? 'text-amber-200' : 'text-cyan-200'}`}>{statusLabel}</span>
        </div>
        {editing ? <div className="mt-3 space-y-3">
          <label className="block text-xs text-slate-300">计划目标
            <textarea value={draftSummary} onChange={e => setDraftSummary(e.target.value)} maxLength={3000} rows={3} className="mt-1 w-full resize-y rounded-lg bg-slate-950 border border-slate-600 p-2 text-sm text-slate-100" />
          </label>
          {draftSteps.map((step, index) => <div key={index} className="space-y-1 rounded-lg border border-white/10 p-2">
            <label className="block text-xs text-slate-300">步骤 {index + 1} 标题
              <input value={step.title} onChange={e => setDraftSteps(steps => steps.map((item, i) => i === index ? { ...item, title: e.target.value } : item))} maxLength={120} className="mt-1 w-full rounded bg-slate-950 border border-slate-600 p-2 text-sm text-slate-100" />
            </label>
            <label className="block text-xs text-slate-300">说明
              <textarea value={step.description} onChange={e => setDraftSteps(steps => steps.map((item, i) => i === index ? { ...item, description: e.target.value } : item))} maxLength={2000} rows={2} className="mt-1 w-full resize-y rounded bg-slate-950 border border-slate-600 p-2 text-sm text-slate-100" />
            </label>
            <button onClick={() => setDraftSteps(steps => steps.filter((_, i) => i !== index))} className="text-xs text-amber-200 min-h-11 px-2">删除此步骤</button>
          </div>)}
          <button onClick={() => setDraftSteps(steps => [...steps, { title: '', description: '' }])} className="w-full rounded-lg border border-slate-500 px-3 py-2 text-sm min-h-11">添加步骤</button>
          <div className="flex gap-2">
            <button onClick={saveEdit} className="flex-1 rounded-lg bg-cyan-200 text-slate-950 px-2 py-2 text-sm font-semibold min-h-11">保存修改</button>
            <button onClick={() => { setEditing(false); setError(''); }} className="rounded-lg border border-slate-500 px-3 py-2 text-sm min-h-11">取消</button>
          </div>
        </div> : <>
          <p className="text-sm text-slate-200 mt-3 whitespace-pre-wrap break-words">{plan.summary}</p>
          <ol className="mt-3 space-y-3">{plan.steps.map((step, index) => <li key={index} className="text-sm">
            <span className="text-cyan-200">{index + 1}. {step.title}</span>
            <p className="text-xs text-slate-300 mt-1 whitespace-pre-wrap break-words">{step.description}</p>
            {step.prerequisites?.length ? <p className="text-xs text-slate-400 mt-1">前置条件：{step.prerequisites.join('；')}</p> : null}
            {step.writeScope ? <p className="text-xs text-slate-400 mt-1">预期写入：{step.writeScope}</p> : null}
          </li>)}</ol>
          {plan.blockers?.length ? <div className="mt-3 rounded-lg border border-amber-300/30 p-2"><p className="text-xs font-semibold text-amber-200">阻塞项</p><ul className="mt-1 list-disc pl-4 text-xs text-amber-100">{plan.blockers.map((blocker, index) => <li key={index} className="break-words">{blocker}</li>)}</ul></div> : null}
          <p className="text-xs text-slate-400 mt-3">{plan.model || '文字模型'} · {new Date(plan.createdAt).toLocaleString()}</p>
          {stale && <p className="text-xs text-amber-200 mt-2">项目内容已变化，计划可能过时，请重新生成。</p>}
          {plan.status === 'proposed' && <div className="mt-3 space-y-2">
            <button disabled={stale || loading} onClick={approve} className="w-full px-3 py-2 rounded-lg bg-cyan-200 text-slate-950 font-semibold text-sm disabled:opacity-50 min-h-11">确认计划</button>
            <div className="flex gap-2">
              <button disabled={stale || loading} onClick={startEdit} className="flex-1 rounded-lg border border-slate-500 px-3 py-2 text-sm disabled:opacity-50 min-h-11">编辑计划</button>
              <button disabled={loading} onClick={reject} className="flex-1 rounded-lg border border-amber-300/40 px-3 py-2 text-sm text-amber-100 min-h-11">拒绝计划</button>
            </div>
          </div>}
          {plan.status === 'rejected' && <p className="text-xs text-slate-400 mt-2">计划已拒绝，项目内容未改变。可修改制作要求后重新生成。</p>}
          {plan.status === 'approved' && <p className="text-xs text-slate-400 mt-2">执行状态：未执行。确认计划仅记录你的选择，不会自动执行生成步骤。</p>}
        </>}
      </div> : <p className="text-sm text-slate-300 leading-6">先在剧情创作中输入故事，再生成计划。结果会保存在当前项目，供你查看和确认。</p>}

      {canStartRevision && !hasContent && <button onClick={buildBreakdown} disabled={loading} className="w-full px-3 py-3 rounded-lg border border-cyan-300/50 text-cyan-100 text-sm disabled:opacity-50 min-h-11">生成角色、场景与分镜候选</button>}
      {canStartRevision && hasContent && <button onClick={buildRevision} disabled={loading} className="w-full px-3 py-3 rounded-lg border border-cyan-300/50 text-cyan-100 text-sm disabled:opacity-50 min-h-11">生成增量修改候选</button>}

      {proposal && <div className="rounded-xl border border-cyan-300/40 p-3 space-y-3">
        <h4 className="text-sm font-semibold">待审核的剧本拆解</h4>
        <p className="text-xs text-slate-300">{proposal.model} · {proposal.scriptData.characters.length} 个角色 · {proposal.scriptData.scenes.length} 个场景 · {proposal.shots.length} 个镜头</p>
        <p className="text-sm text-slate-200 break-words">{proposal.scriptData.logline}</p>
        <div className="text-xs text-slate-300 leading-6">
          <p>角色：{proposal.scriptData.characters.map(c => c.name).join('、') || '无'}</p>
          <p>场景：{proposal.scriptData.scenes.map(s => s.location).join('、')}</p>
          <ol className="list-decimal pl-5">{proposal.shots.map(s => <li key={s.id} className="break-words">{s.actionSummary}</li>)}</ol>
        </div>
        <p className="text-xs text-slate-400">确认后才会写入项目；已有项目内容或原文变更时不可应用。</p>
        <div className="flex gap-2">
          <button onClick={applyCandidate} disabled={loading || !applicable} className="flex-1 rounded-lg bg-cyan-200 text-slate-950 px-2 py-2 text-sm disabled:opacity-50 min-h-11">确认并创建</button>
          <button onClick={() => updateProject(p => ({ ...p, agentBreakdown: undefined }))} className="rounded-lg border border-slate-500 px-3 py-2 text-sm min-h-11">丢弃</button>
        </div>
      </div>}
      {proposal && !applicable && <p className="text-xs text-amber-200">候选与当前计划不匹配或项目已变化，请丢弃后重新生成。</p>}

      {revision && <div className="rounded-xl border border-cyan-300/40 p-3 space-y-3">
        <h4 className="text-sm font-semibold">待审核的增量修改</h4>
        <p className="text-xs text-slate-300">{revision.model} · {new Date(revision.createdAt).toLocaleString()}</p>
        {revisionPreview ? <ul className="list-disc pl-5 text-xs text-slate-200 space-y-1">{revisionPreview.changes.map((change, index) => <li key={index} className="break-words">{change}</li>)}</ul> : <p className="text-xs text-amber-200">候选与当前计划或项目内容不匹配，请丢弃后重新生成。</p>}
        <p className="text-xs text-slate-400">确认后只写入下列变化；未列出的角色、场景、镜头、素材和版本保持不变。</p>
        <div className="flex gap-2">
          <button onClick={applyRevisionCandidate} disabled={loading || !revisionPreview} className="flex-1 rounded-lg bg-cyan-200 text-slate-950 px-2 py-2 text-sm disabled:opacity-50 min-h-11">确认写入</button>
          <button onClick={() => updateProject(p => ({ ...p, agentRevision: undefined }))} className="rounded-lg border border-slate-500 px-3 py-2 text-sm min-h-11">丢弃</button>
        </div>
      </div>}

      {loadingAction && <p role="status" className="text-sm text-cyan-200">{loadingAction === 'plan' ? '正在生成制作计划…' : loadingAction === 'breakdown' ? '正在拆解角色、场景和分镜…' : '正在生成增量修改候选…'}</p>}
      {error && <p role="alert" className="text-sm text-amber-200">{error}</p>}
    </div>
    <div className="border-t border-white/10 p-4">
      <label htmlFor="agent-instruction" className="block text-xs text-slate-300 mb-2">制作要求</label>
      <textarea id="agent-instruction" value={instruction} onChange={e => setInstruction(e.target.value)} maxLength={2000} rows={3} disabled={loading} className="w-full resize-y rounded-lg bg-slate-950 border border-slate-600 p-3 text-sm text-slate-100" />
      <button onClick={generate} disabled={loading} className="mt-2 w-full px-3 py-3 rounded-lg bg-cyan-200 text-slate-950 font-semibold text-sm disabled:opacity-50 min-h-11">{loadingAction === 'plan' ? '正在生成计划…' : plan ? '重新生成计划' : '生成制作计划'}</button>
      <p className="text-xs text-slate-400 mt-2">将调用已配置的文字模型，可能消耗积分。图片与视频不会自动生成。</p>
    </div>
  </aside>;
}
