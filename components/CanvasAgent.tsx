import React, { useRef, useState } from 'react';
import {
  Plus,
  Zap,
  ArrowUp,
  Copy,
  Crosshair,
  GitBranch,
  Clock,
  X,
  FileText,
  Image as ImageIcon,
  Film,
  AtSign,
  CheckCircle2,
  CircleDot,
  ChevronDown,
  ChevronRight,
  Sparkles,
  Cpu,
  Wand2,
} from 'lucide-react';
import type { ProjectState, WorkspaceScope, WorkspaceActivity } from '../types';
import {
  approveAgentPlan,
  createPlanSnapshot,
  rejectAgentPlan,
  requestAgentPlan,
  updateAgentPlan,
} from '../services/agentPlan';
import { applyBreakdown, canStoreBreakdown, requestBreakdown } from '../services/agentBreakdown';
import { shotStatus } from '../services/shotVersions';
import {
  appendWorkspaceActivity,
  getWorkspaceContext,
  getCharacterPrimaryLook,
} from '../services/workspaceContext';
import { makeIdempotencyKey } from '../services/modelGatewayClient';
import {
  applyRevision,
  canStoreRevision,
  previewRevision,
  requestProjectRevision,
} from '../services/agentRevision';
import { getDirectorSkillById } from '../services/directorSkills';

interface Props {
  scope?: WorkspaceScope | null;
  project: ProjectState;
  updateProject: (update: (p: ProjectState) => ProjectState) => void;
  onSelectScope?: (scope: WorkspaceScope | null) => void;
  onClose?: () => void;
  onOpenDirectorSkills?: () => void;
  onOpenModelConfig?: () => void;
  onLoadDemoProject?: () => void;
}
type LoadingAction = 'plan' | 'breakdown' | 'revision';

export default function CanvasAgent({
  project,
  updateProject,
  scope,
  onSelectScope,
  onClose,
  onOpenDirectorSkills,
  onOpenModelConfig,
  onLoadDemoProject,
}: Props) {
  const [instruction, setInstruction] = useState('');
  const [activeRequest, setActiveRequest] = useState<string | null>(null);
  const [showMentionMenu, setShowMentionMenu] = useState(false);
  const [showPlanDrawer, setShowPlanDrawer] = useState(false);
  const [planTrackerExpanded, setPlanTrackerExpanded] = useState(true);
  const context = scope ? getWorkspaceContext(project, scope) : null;
  const scopedShot =
    scope?.kind === 'shot' ? project.shots.find((s) => s.id === scope.id) : undefined;
  const selectedGenerating = !!scopedShot && shotStatus(scopedShot) === 'generating';
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [loadingAction, setLoadingAction] = useState<LoadingAction | null>(null);
  const [editing, setEditing] = useState(false);
  const [draftSummary, setDraftSummary] = useState('');
  const [draftSteps, setDraftSteps] = useState<
    { title: string; description: string; prerequisites?: string[]; writeScope?: string }[]
  >([]);
  const requestLock = useRef(false);
  const latestProject = useRef(project);
  latestProject.current = project;
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const plan = project.agentPlan;
  const stale = !!plan && plan.sourceSnapshot !== createPlanSnapshot(project);
  const proposal = project.agentBreakdown;
  const revision = project.agentRevision;
  const revisionPreview = revision ? previewRevision(project, revision) : null;
  const applicable = !!proposal?.planId && canStoreBreakdown(project, proposal, proposal.planId);
  const hasContent = !!project.scriptData || project.shots.length > 0;
  const canStartRevision = !!plan && plan.status === 'approved' && !stale && !proposal && !revision;
  const activeDirector = getDirectorSkillById(project.directorSkillId || 'zhang-yimou-color-ritual');

  // 5 阶段工业化制作进度追踪 (1:1 对应参考图右上角 `📋 制作计划 4/5`)
  const hasPlan = !!project.rawScript || !!project.agentPlan;
  const hasAssets =
    (project.scriptData?.characters?.length || 0) > 0 &&
    (project.scriptData?.scenes?.length || 0) > 0;
  const hasShots = project.shots.length > 0;
  const hasKeyframes = project.shots.some((s) => (s.keyframes?.length || 0) > 0);
  const hasVideos = project.shots.some((s) => !!s.interval?.videoUrl);

  const pipelineSteps = [
    { id: 1, label: '1. 制作计划', done: hasPlan, desc: '故事梗概与导演美学挂载' },
    { id: 2, label: '2. 资产锚点', done: hasAssets, desc: '角色四宫格定妆与场景锚定' },
    { id: 3, label: '3. 分镜', done: hasShots, desc: '景别、运镜与 180° 站位记忆' },
    { id: 4, label: '4. 视频生成', done: hasKeyframes, desc: '首尾关键帧与动态视频区间' },
    { id: 5, label: '5. 后期', done: hasVideos, desc: '配音对白、混音与成片交付' },
  ];
  const completedStepsCount = pipelineSteps.filter((s) => s.done).length;

  const resolveScopeThumb = (targetScope?: WorkspaceScope | null): string | undefined => {
    if (!targetScope) return undefined;
    if (targetScope.kind === 'character') {
      const c = project.scriptData?.characters.find((x) => String(x.id) === targetScope.id);
      return c ? getCharacterPrimaryLook(c).imageUrl : undefined;
    }
    if (targetScope.kind === 'scene') {
      return project.scriptData?.scenes.find((x) => String(x.id) === targetScope.id)?.referenceImage;
    }
    const s = project.shots.find((x) => x.id === targetScope.id);
    return s?.keyframes?.find((k) => k.type === 'start')?.imageUrl;
  };

  const generate = async () => {
    if (requestLock.current) return;
    requestLock.current = true;
    setLoading(true);
    setLoadingAction('plan');
    setError('');
    try {
      const nextPlan = await requestAgentPlan(project, instruction);
      const current = latestProject.current;
      if (
        current.id !== nextPlan.projectId ||
        createPlanSnapshot(current) !== nextPlan.sourceSnapshot
      ) {
        setError('项目内容已变化，本次计划未保存，请重新生成。');
        return;
      }
      updateProject((value) =>
        value.id === nextPlan.projectId && createPlanSnapshot(value) === nextPlan.sourceSnapshot
          ? {
              ...value,
              agentPlan: nextPlan,
              agentBreakdown: undefined,
              agentRevision: undefined,
            }
          : value
      );
      setShowPlanDrawer(true);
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
    updateProject((current) => approveAgentPlan(current) || current);
  };

  const reject = () => {
    if (!plan || !window.confirm('拒绝后不会执行该计划，项目内容保持不变。确定拒绝？')) return;
    updateProject((current) => rejectAgentPlan(current) || current);
  };

  const startEdit = () => {
    if (!plan) return;
    setDraftSummary(plan.summary);
    setDraftSteps(plan.steps.map((step) => ({ ...step })));
    setEditing(true);
    setError('');
  };

  const saveEdit = () => {
    const next = updateAgentPlan(project, draftSummary, draftSteps);
    if (!next) {
      setError('计划已变化或不可编辑，请重新生成后再修改。');
      return;
    }
    updateProject((current) => updateAgentPlan(current, draftSummary, draftSteps) || current);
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
      updateProject((value) =>
        canStoreBreakdown(value, result, planId) ? { ...value, agentBreakdown: result } : value
      );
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
    updateProject((current) => applyBreakdown(current, proposal) || current);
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
      updateProject((value) =>
        canStoreRevision(value, result, planId) ? { ...value, agentRevision: result } : value
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : '修改候选生成失败');
    } finally {
      requestLock.current = false;
      setLoading(false);
      setLoadingAction(null);
    }
  };

  const updateActivityStatus = (
    p: ProjectState,
    id: string | undefined,
    status: WorkspaceActivity['status'],
    message: string
  ) => {
    const activity = p.workspaceActivities?.find((item) => item.id === id);
    return activity ? appendWorkspaceActivity(p, { ...activity, status, message }) : p;
  };

  const buildScopedRevision = async () => {
    if (
      !scope ||
      !context ||
      selectedGenerating ||
      requestLock.current ||
      !instruction.trim() ||
      revision ||
      proposal
    )
      return;
    requestLock.current = true;
    setLoading(true);
    setLoadingAction('revision');
    setError('');
    const activity: WorkspaceActivity = {
      id: makeIdempotencyKey('workspace'),
      instruction: instruction.trim(),
      scope: { ...scope },
      createdAt: Date.now(),
      status: 'pending',
      message: '正在生成局部修改候选',
    };
    setActiveRequest(activity.id);
    updateProject((p) => appendWorkspaceActivity(p, activity));
    try {
      const result = {
        ...(await requestProjectRevision(project, activity.instruction, activity.scope)),
        activityId: activity.id,
      };
      if (!canStoreRevision(latestProject.current, result))
        throw new Error('项目内容已变化，本次候选未保存，请重新提交。');
      updateProject((p) =>
        canStoreRevision(p, result)
          ? appendWorkspaceActivity(
              { ...p, agentRevision: result },
              {
                ...activity,
                status: 'proposed',
                model: result.model,
                message: '已生成修改候选，等待审核差异',
              }
            )
          : updateActivityStatus(p, activity.id, 'failed', '项目内容已变化，候选未保存')
      );
      setInstruction('');
    } catch (e) {
      const message = e instanceof Error ? e.message : '局部修改请求失败';
      setError(message);
      updateProject((p) => appendWorkspaceActivity(p, { ...activity, status: 'failed', message }));
    } finally {
      requestLock.current = false;
      setLoading(false);
      setLoadingAction(null);
      setActiveRequest(null);
    }
  };

  const applyRevisionCandidate = () => {
    if (!revision || !revisionPreview) {
      setError('候选与当前项目内容不匹配，请丢弃后重新生成。');
      return;
    }
    updateProject((current) => {
      const next = applyRevision(current, revision);
      return next
        ? updateActivityStatus(
            next,
            revision.activityId,
            'applied',
            '已写入选中对象；已有媒体保留，可进入制作生成新版本'
          )
        : current;
    });
  };

  const statusLabel =
    plan?.status === 'approved' ? '已确认' : plan?.status === 'rejected' ? '已拒绝' : '待确认';
  const currentThumb = resolveScopeThumb(scope);

  return (
    <aside
      className="w-full shrink-0 bg-[#111116] flex flex-col min-h-0 select-none"
      aria-label="漫剧制作计划"
    >
      {/* Top Header (对应参考图右上角标题栏) */}
      <div className="h-13 shrink-0 px-4 border-b border-white/[0.08] flex items-center justify-between bg-[#14141c]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block shrink-0" />
          <h3 className="text-xs font-bold text-zinc-100 truncate">
            {project.title || '智能导演助手'}
          </h3>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => inputRef.current?.focus()}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/10 transition-colors"
            title="新建创作指令"
          >
            <Plus size={14} />
          </button>
          <button
            type="button"
            onClick={() => setShowPlanDrawer((v) => !v)}
            className={`p-1.5 rounded-lg transition-colors ${
              showPlanDrawer || plan
                ? 'text-cyan-300 hover:bg-white/10'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/10'
            }`}
            title="全项目制作计划详情"
          >
            <Clock size={14} />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/10 transition-colors"
              title="收起对话栏"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Collapsible 5-Stage `📋 制作计划 4/5` Tracker Card (1:1 还原参考图右上角进度卡) */}
      <div className="px-3.5 pt-3 shrink-0">
        <div className="rounded-2xl border border-white/[0.09] bg-[#171721] overflow-hidden shadow-lg">
          <button
            type="button"
            onClick={() => setPlanTrackerExpanded((v) => !v)}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-zinc-100 hover:bg-white/[0.03] transition-colors"
          >
            <div className="flex items-center gap-2">
              <FileText size={13} className="text-cyan-400" />
              <span>制作计划</span>
            </div>
            <div className="flex items-center gap-1.5 text-zinc-400 font-mono text-[11px]">
              <span className="text-emerald-300 font-bold">{completedStepsCount}</span>
              <span>/</span>
              <span>{pipelineSteps.length}</span>
              {planTrackerExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            </div>
          </button>

          {planTrackerExpanded && (
            <div className="px-3.5 pb-3 pt-1 border-t border-white/[0.06] space-y-1.5">
              {pipelineSteps.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between text-xs py-1 px-2 rounded-lg hover:bg-white/[0.03] transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {st.done ? (
                      <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
                    ) : (
                      <CircleDot size={13} className="text-cyan-400 animate-pulse shrink-0" />
                    )}
                    <span
                      className={`truncate ${
                        st.done ? 'text-zinc-200 font-medium' : 'text-zinc-400'
                      }`}
                    >
                      {st.label}
                    </span>
                    <span className="text-[10px] text-zinc-500 truncate hidden sm:inline">
                      · {st.desc}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (st.id === 2 && project.scriptData?.characters[0]) {
                        onSelectScope?.({
                          kind: 'character',
                          id: String(project.scriptData.characters[0].id),
                        });
                      } else if (st.id >= 3 && project.shots[0]) {
                        onSelectScope?.({ kind: 'shot', id: project.shots[0].id });
                      } else {
                        onSelectScope?.(null);
                      }
                    }}
                    className="text-zinc-500 hover:text-cyan-300 p-0.5"
                    title="定位到对应画布节点"
                  >
                    <Crosshair size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Scrollable Chat & Plan Stream */}
      <div className="p-3.5 overflow-y-auto flex-1 space-y-3.5 select-text">
        {/* Current Scope Banner Pill */}
        <section className="rounded-2xl bg-[#181822] border border-white/[0.08] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-zinc-400">当前作用范围</span>
            {scope && onSelectScope && (
              <button
                type="button"
                onClick={() => onSelectScope(null)}
                className="text-[10px] text-cyan-300 hover:underline"
              >
                切换为全项目
              </button>
            )}
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            {currentThumb && (
              <img
                src={currentThumb}
                alt=""
                className="w-7 h-7 rounded-lg object-cover border border-white/15 shrink-0"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-cyan-200 truncate">
                {context?.title || '全项目主控台'}
              </p>
              <p className="text-[10px] text-zinc-400 truncate">
                已挂载：{activeDirector.directorName} · {activeDirector.name}
              </p>
            </div>
          </div>
          {context?.references.length ? (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {context.references.map((r, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 text-[10px] bg-[#222230] text-zinc-200 px-2 py-0.5 rounded-md border border-white/10"
                >
                  <img src={r.url} alt="" className="w-3.5 h-3.5 rounded-sm object-cover" />
                  {r.label}
                </span>
              ))}
            </div>
          ) : null}
        </section>

        {/* Conversation Stream (`workspaceActivities`) */}
        {(project.workspaceActivities || []).length > 0 && (
          <section aria-label="创作历史" className="space-y-3.5">
            <ol className="space-y-3.5">
              {(project.workspaceActivities || []).slice(-12).map((activity) => {
                const actCtx = getWorkspaceContext(project, activity.scope);
                const actThumb = resolveScopeThumb(activity.scope);
                const actTitle = actCtx?.title || '全项目';
                return (
                  <li key={activity.id} className="space-y-2.5 text-xs">
                    {/* User Bubble */}
                    <div className="ml-4 rounded-2xl bg-[#20202c] border border-white/[0.08] p-3 text-zinc-100 shadow">
                      <div className="mb-1.5 flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => onSelectScope?.(activity.scope)}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#2c2c3c] border border-white/15 text-[11px] text-zinc-200 hover:border-cyan-400/50"
                        >
                          {actThumb ? (
                            <img
                              src={actThumb}
                              alt=""
                              className="w-3.5 h-3.5 rounded-sm object-cover"
                            />
                          ) : (
                            <FileText size={11} className="text-cyan-300" />
                          )}
                          <span className="truncate max-w-[140px]">{actTitle}</span>
                        </button>
                        <span className="text-[10px] text-zinc-500 ml-auto">
                          {new Date(activity.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap break-words leading-5 text-zinc-100">
                        {activity.instruction}
                      </p>
                    </div>

                    {/* Agent Response Block */}
                    <div className="pl-1 space-y-2">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" />
                        <span className="font-bold text-zinc-100 tracking-tight">漫剧导演助手</span>
                        <span className="text-[11px] text-emerald-300">
                          {activity.status === 'applied'
                            ? '已完成写入'
                            : activity.status === 'proposed'
                              ? '待审核候选'
                              : activity.status === 'discarded'
                                ? '已丢弃'
                                : activity.status === 'failed'
                                  ? '请求未完成'
                                  : '处理中'}
                        </span>
                      </div>

                      <p className="text-xs text-zinc-200 leading-5 whitespace-pre-wrap break-words">
                        {activity.status === 'pending' && activity.id !== activeRequest
                          ? '上次请求的结果尚未确认，可能已中断。不会自动重新提交。'
                          : activity.message}
                      </p>

                      {actThumb && (
                        <div className="space-y-1.5 pt-1">
                          <div
                            onClick={() => onSelectScope?.(activity.scope)}
                            className="w-24 h-16 rounded-xl overflow-hidden border border-white/15 bg-[#0b0b0e] cursor-pointer hover:border-cyan-400 transition-colors relative"
                          >
                            <img
                              src={actThumb}
                              alt={actTitle}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-x-0 bottom-0 bg-black/75 px-1.5 py-0.5 text-[9px] text-zinc-200 truncate text-center">
                              {actTitle}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 text-zinc-500">
                            <button
                              type="button"
                              onClick={() =>
                                navigator.clipboard?.writeText(activity.instruction).catch(() => {})
                              }
                              className="p-1 hover:text-zinc-200"
                              title="复制指令"
                            >
                              <Copy size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onSelectScope?.(activity.scope)}
                              className="p-1 hover:text-zinc-200"
                              title="在画布中定位该对象"
                            >
                              <Crosshair size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setInstruction(activity.instruction)}
                              className="p-1 hover:text-zinc-200"
                              title="以此为基础继续修改"
                            >
                              <GitBranch size={12} />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        {/* Full-Project Plan Accordion */}
        <details
          open={showPlanDrawer}
          className="text-xs rounded-2xl border border-white/[0.08] bg-[#161620] p-3"
        >
          <summary className="cursor-pointer py-1 font-semibold text-zinc-200 flex items-center justify-between">
            <span>全项目制作计划书</span>
            {plan && (
              <span
                className={`text-[11px] ${
                  plan.status === 'rejected' ? 'text-amber-200' : 'text-cyan-300'
                }`}
              >
                {statusLabel}
              </span>
            )}
          </summary>
          {plan ? (
            <div className="mt-3 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-2">
                <span>执行状态：未执行</span>
                {plan.model && <span className="font-mono text-zinc-500">{plan.model}</span>}
              </div>
              {editing ? (
                <div className="mt-2 space-y-3">
                  <label className="block text-xs text-zinc-300">
                    计划目标
                    <textarea
                      value={draftSummary}
                      onChange={(e) => setDraftSummary(e.target.value)}
                      maxLength={3000}
                      rows={3}
                      className="mt-1 w-full resize-y rounded-lg bg-[#0d0d12] border border-white/15 p-2 text-xs text-zinc-100"
                    />
                  </label>
                  <div className="space-y-2.5">
                    {draftSteps.map((step, index) => (
                      <div
                        key={index}
                        className="rounded-lg bg-[#0d0d12] border border-white/10 p-2 space-y-1.5"
                      >
                        <label className="block text-[11px] text-zinc-400">
                          步骤 {index + 1} 标题
                          <input
                            type="text"
                            value={step.title}
                            maxLength={120}
                            onChange={(e) => {
                              const title = e.target.value;
                              setDraftSteps((prev) =>
                                prev.map((s, i) => (i === index ? { ...s, title } : s))
                              );
                            }}
                            className="mt-1 w-full rounded bg-[#161620] border border-white/15 px-2 py-1 text-xs text-zinc-100"
                          />
                        </label>
                        <label className="block text-[11px] text-zinc-400">
                          步骤 {index + 1} 说明
                          <textarea
                            value={step.description}
                            maxLength={2000}
                            rows={2}
                            onChange={(e) => {
                              const description = e.target.value;
                              setDraftSteps((prev) =>
                                prev.map((s, i) => (i === index ? { ...s, description } : s))
                              );
                            }}
                            className="mt-1 w-full resize-y rounded bg-[#161620] border border-white/15 p-1.5 text-xs text-zinc-100"
                          />
                        </label>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={saveEdit}
                      className="flex-1 rounded-lg bg-cyan-300 text-slate-950 px-2 py-1.5 text-xs font-semibold"
                    >
                      保存修改
                    </button>
                    <button
                      onClick={() => {
                        setEditing(false);
                        setError('');
                      }}
                      className="rounded-lg border border-white/15 px-3 py-1.5 text-xs"
                    >
                      取消
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-xs text-zinc-200 mt-1 whitespace-pre-wrap break-words leading-5">
                    {plan.summary}
                  </p>
                  {plan.blockers && plan.blockers.length > 0 && (
                    <div className="mt-2 rounded-lg border border-amber-400/30 bg-amber-950/30 p-2 text-[11px] text-amber-200 space-y-1">
                      <div className="font-semibold">阻塞与待准备项：</div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {plan.blockers.map((blocker, idx) => (
                          <li key={idx}>{blocker}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <ol className="mt-2.5 space-y-2">
                    {plan.steps.map((step, index) => (
                      <li key={index} className="text-xs rounded-lg bg-[#111118] border border-white/[0.06] p-2">
                        <span className="text-cyan-200 font-medium">
                          {index + 1}. {step.title}
                        </span>
                        <p className="text-[11px] text-zinc-300 mt-0.5 leading-5">
                          {step.description}
                        </p>
                        {step.prerequisites && step.prerequisites.length > 0 && (
                          <p className="text-[10px] text-zinc-400 mt-1">
                            前置条件：{step.prerequisites.join('；')}
                          </p>
                        )}
                        {step.writeScope && (
                          <p className="text-[10px] text-emerald-300/80 mt-0.5">
                            写入范围：{step.writeScope}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                  {plan.status === 'proposed' && (
                    <div className="mt-3 space-y-2">
                      <button
                        disabled={stale || loading}
                        onClick={approve}
                        className="w-full px-3 py-2 rounded-lg bg-cyan-300 text-slate-950 font-semibold text-xs disabled:opacity-50"
                      >
                        确认计划
                      </button>
                      <div className="flex gap-2">
                        <button
                          disabled={stale || loading}
                          onClick={startEdit}
                          className="flex-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs"
                        >
                          编辑计划
                        </button>
                        <button
                          disabled={loading}
                          onClick={reject}
                          className="flex-1 rounded-lg border border-amber-300/40 px-3 py-1.5 text-xs text-amber-100"
                        >
                          拒绝计划
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <p className="text-xs text-zinc-400 leading-5 mt-2">
              在下方输入框描述你想创作的故事，或直接点击快捷胶囊一键生成。
            </p>
          )}
        </details>

        {canStartRevision && !hasContent && (
          <button
            onClick={buildBreakdown}
            disabled={loading}
            className="w-full px-3 py-2.5 rounded-xl border border-cyan-300/50 text-cyan-100 text-xs disabled:opacity-50 min-h-10"
          >
            生成角色、场景与分镜候选
          </button>
        )}
        {canStartRevision && hasContent && (
          <button
            onClick={buildRevision}
            disabled={loading}
            className="w-full px-3 py-2.5 rounded-xl border border-cyan-300/50 text-cyan-100 text-xs disabled:opacity-50 min-h-10"
          >
            生成增量修改候选
          </button>
        )}

        {/* Breakdown Proposal Review Card */}
        {proposal && (
          <div className="rounded-2xl border border-cyan-400/40 bg-[#161620] p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-zinc-100">待审核的剧本拆解</h4>
              <span className="text-[10px] font-mono text-zinc-400">{proposal.model}</span>
            </div>
            <p className="text-xs text-zinc-300">
              {proposal.scriptData.characters.length} 个角色 ·{' '}
              {proposal.scriptData.scenes.length} 个场景 · {proposal.shots.length} 个镜头
            </p>
            <div className="max-h-48 overflow-y-auto space-y-2 rounded-xl bg-[#0d0d12] border border-white/10 p-2.5 text-[11px] text-zinc-300">
              {proposal.scriptData.characters.length > 0 && (
                <div>
                  <span className="text-emerald-300 font-semibold">角色：</span>
                  {proposal.scriptData.characters.map((c) => c.name).join('、')}
                </div>
              )}
              {proposal.scriptData.scenes.length > 0 && (
                <div>
                  <span className="text-cyan-300 font-semibold">场景：</span>
                  {proposal.scriptData.scenes.map((s) => s.location).join('、')}
                </div>
              )}
              <div className="space-y-1 pt-1 border-t border-white/[0.06]">
                {proposal.shots.slice(0, 6).map((s, idx) => (
                  <div key={s.id} className="truncate text-zinc-300">
                    #{idx + 1} [{s.cameraMovement || '固定'}] {s.actionSummary}
                  </div>
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={applyCandidate}
                disabled={loading || !applicable}
                className="flex-1 rounded-lg bg-cyan-300 text-slate-950 px-2 py-2 text-xs font-semibold disabled:opacity-50"
              >
                确认并创建
              </button>
              <button
                onClick={() => updateProject((p) => ({ ...p, agentBreakdown: undefined }))}
                className="rounded-lg border border-white/15 px-3 py-2 text-xs"
              >
                丢弃
              </button>
            </div>
          </div>
        )}

        {/* Scoped Revision Diff Card */}
        {revision && (
          <div className="rounded-2xl border border-cyan-400/40 bg-[#161620] p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-zinc-100">待审核的增量修改</h4>
              <span className="text-[10px] font-mono text-zinc-400">{revision.model}</span>
            </div>
            {revisionPreview ? (
              <div className="space-y-2">
                <ul className="space-y-1 text-xs text-cyan-200 list-disc pl-4">
                  {revisionPreview.changes.map((change, idx) => (
                    <li key={idx}>{change}</li>
                  ))}
                </ul>
                {revisionPreview.details.length > 0 && (
                  <div className="max-h-48 overflow-y-auto space-y-1.5 rounded-xl bg-[#0d0d12] border border-white/10 p-2.5 text-[11px]">
                    {revisionPreview.details.map((item, idx) => (
                      <div key={idx} className="space-y-0.5 border-b border-white/[0.06] pb-1.5 last:border-b-0 last:pb-0">
                        <div className="font-semibold text-zinc-200">{item.label}</div>
                        {item.before && (
                          <div className="text-rose-300/80 line-through break-words">
                            原值：{item.before}
                          </div>
                        )}
                        <div className="text-emerald-300 break-words">新值：{item.after}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-amber-200 break-words">
                {revision.shots.map((s) => s.actionSummary).join('；') ||
                  '候选与当前项目快照不一致，请重新生成'}
              </p>
            )}
            <div className="flex gap-2">
              <button
                onClick={applyRevisionCandidate}
                disabled={loading || !revisionPreview}
                className="flex-1 rounded-lg bg-cyan-300 text-slate-950 px-2 py-2 text-xs font-semibold disabled:opacity-50"
              >
                应用修改候选
              </button>
              <button
                onClick={() =>
                  updateProject((p) =>
                    updateActivityStatus(
                      { ...p, agentRevision: undefined },
                      revision.activityId,
                      'discarded',
                      '已丢弃修改候选'
                    )
                  )
                }
                className="rounded-lg border border-white/15 px-3 py-2 text-xs"
              >
                丢弃
              </button>
            </div>
          </div>
        )}

        {loadingAction && (
          <p role="status" className="text-xs text-cyan-200 animate-pulse">
            {loadingAction === 'plan'
              ? '正在生成制作计划…'
              : loadingAction === 'breakdown'
                ? '正在拆解角色、场景和分镜…'
                : '正在生成增量修改候选…'}
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="text-xs text-amber-200 bg-amber-950/40 p-2.5 rounded-xl border border-amber-500/30"
          >
            {error}
          </p>
        )}
      </div>

      {/* Bottom Smart Composer Box (1:1 还原参考图底部 `输入想创作的内容。 @ 选择素材或插件 · / 使用技能` + `+ 📦 模型 🧩 技能 自动 ∨ ↑`) */}
      <div className="border-t border-white/[0.08] p-3 bg-[#14141c] relative space-y-2">
        {/* Quick Smart Action Chips ("傻瓜化"一键操作胶囊) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {onOpenDirectorSkills && (
            <button
              type="button"
              onClick={onOpenDirectorSkills}
              className="shrink-0 px-2.5 py-1 rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-[11px] text-amber-200 flex items-center gap-1 transition-colors"
            >
              <Sparkles size={11} className="text-amber-400" />
              <span>切换导演风格</span>
            </button>
          )}
          {onLoadDemoProject && (
            <button
              type="button"
              onClick={onLoadDemoProject}
              className="shrink-0 px-2.5 py-1 rounded-full bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 text-[11px] text-cyan-200 flex items-center gap-1 transition-colors"
            >
              <Wand2 size={11} className="text-cyan-400" />
              <span>一键装载示范大片</span>
            </button>
          )}
        </div>

        {/* @ Mention Quick Picker Popover */}
        {showMentionMenu && onSelectScope && (
          <div className="absolute bottom-full left-3 right-3 mb-2 max-h-56 overflow-y-auto rounded-2xl border border-white/15 bg-[#1b1b26] p-2 shadow-2xl z-30 space-y-1">
            <div className="flex items-center justify-between px-2 py-1 text-[11px] text-zinc-400">
              <span>选择 @ 引用素材或调用 / 技能</span>
              <button type="button" onClick={() => setShowMentionMenu(false)}>
                <X size={12} />
              </button>
            </div>
            {onOpenDirectorSkills && (
              <button
                type="button"
                onClick={() => {
                  setShowMentionMenu(false);
                  onOpenDirectorSkills();
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-xs text-amber-200 flex items-center gap-2"
              >
                <Sparkles size={12} className="text-amber-400" />
                <span>/ 技能 · 打开 20 位电影大师美学库</span>
              </button>
            )}
            {(project.scriptData?.characters || []).map((c) => (
              <button
                key={`c-${c.id}`}
                type="button"
                onClick={() => {
                  onSelectScope({ kind: 'character', id: String(c.id) });
                  setShowMentionMenu(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-xs text-zinc-200 flex items-center gap-2"
              >
                <ImageIcon size={12} className="text-emerald-400" />
                <span>@ 角色 · {c.name}</span>
              </button>
            ))}
            {(project.scriptData?.scenes || []).map((s) => (
              <button
                key={`s-${s.id}`}
                type="button"
                onClick={() => {
                  onSelectScope({ kind: 'scene', id: String(s.id) });
                  setShowMentionMenu(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-xs text-zinc-200 flex items-center gap-2"
              >
                <FileText size={12} className="text-cyan-400" />
                <span>@ 场景 · {s.location}</span>
              </button>
            ))}
            {project.shots.map((sh, idx) => (
              <button
                key={`sh-${sh.id}`}
                type="button"
                onClick={() => {
                  onSelectScope({ kind: 'shot', id: sh.id });
                  setShowMentionMenu(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-xs text-zinc-200 flex items-center gap-2 truncate"
              >
                <Film size={12} className="text-purple-400 shrink-0" />
                <span className="truncate">
                  @ 镜头 {idx + 1} · {sh.actionSummary.slice(0, 22)}
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="rounded-2xl bg-[#1b1b26] border border-white/10 p-3 focus-within:border-cyan-400/50 transition-colors shadow-inner">
          {context && (
            <div className="flex items-center justify-between mb-1.5">
              <span className="inline-flex items-center gap-1 text-[10px] bg-cyan-500/15 text-cyan-200 px-2 py-0.5 rounded-full border border-cyan-400/30">
                <AtSign size={10} />
                {context.title}
              </span>
            </div>
          )}

          <label htmlFor="agent-instruction" className="sr-only">
            制作要求
          </label>
          <textarea
            ref={inputRef}
            id="agent-instruction"
            value={instruction}
            onChange={(e) => {
              const val = e.target.value;
              setInstruction(val);
              if (val.endsWith('@') || val.endsWith('/')) {
                setShowMentionMenu(true);
              }
            }}
            maxLength={2000}
            placeholder="输入想创作的内容。 @ 选择素材或插件 · / 使用技能"
            rows={3}
            disabled={loading}
            className="w-full resize-none bg-transparent text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none leading-5"
          />

          {/* Composer Bottom Pill Toolbar (`+`, `📦 模型`, `🧩 技能`, `自动 ∨`, `↑`) */}
          <div className="flex items-center justify-between pt-2 mt-1 border-t border-white/[0.06]">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setShowMentionMenu((v) => !v)}
                className="w-7 h-7 rounded-full bg-white/[0.07] hover:bg-white/15 flex items-center justify-center text-zinc-300"
                title="引用素材 (@)"
              >
                <Plus size={14} />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onOpenModelConfig) onOpenModelConfig();
                  else setShowMentionMenu((v) => !v);
                }}
                className="px-2.5 py-1 rounded-full bg-white/[0.07] hover:bg-white/15 text-[11px] text-zinc-200 flex items-center gap-1"
                title="配置或切换模型网关"
              >
                <Cpu size={11} className="text-cyan-300" />
                <span>模型</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onOpenDirectorSkills) onOpenDirectorSkills();
                  else setShowMentionMenu((v) => !v);
                }}
                className="px-2.5 py-1 rounded-full bg-white/[0.07] hover:bg-white/15 text-[11px] text-zinc-200 flex items-center gap-1"
                title="挂载或切换 20 位导演美学 Skill"
              >
                <Sparkles size={11} className="text-amber-300" />
                <span>技能</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (scope && onSelectScope) {
                    onSelectScope(null);
                  } else if (project.shots[0] && onSelectScope) {
                    onSelectScope({ kind: 'shot', id: project.shots[0].id });
                  } else {
                    setShowMentionMenu((v) => !v);
                  }
                }}
                className="px-2.5 py-1 rounded-full bg-white/[0.07] hover:bg-white/15 text-[11px] text-zinc-200 flex items-center gap-1"
                title={context ? '当前为选中对象局部修订模式（点击切回全项目策划）' : '当前为全项目策划模式（点击选择局部对象）'}
              >
                <Zap size={11} className="text-amber-300" />
                <span>{context ? '局部精修 ∨' : '全片策划 ∨'}</span>
              </button>

              <button
                type="button"
                onClick={() => (context ? buildScopedRevision() : generate())}
                disabled={
                  loading ||
                  !instruction.trim() ||
                  !!revision ||
                  !!proposal ||
                  (context ? selectedGenerating : false)
                }
                aria-label="提交制作指令"
                className="w-7 h-7 rounded-full bg-zinc-200 hover:bg-white text-slate-950 flex items-center justify-center disabled:opacity-30 shadow transition-colors"
              >
                <ArrowUp size={14} strokeWidth={2.5} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
