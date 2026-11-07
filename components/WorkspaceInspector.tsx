import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Image as ImageIcon,
  Film,
  Volume2,
  AlertTriangle,
  Copy,
  Download,
  Upload,
  ShieldAlert,
  Search,
  Scissors,
  X,
  FileText,
  Sparkles,
  Play,
  Heart,
  Layers,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import type { ProjectState, ShotVersionKind, WorkspaceScope } from '../types';
import {
  getWorkspaceContext,
  buildContinuityPrompt,
  getProductionChecks,
  findAffectedShots,
  markScopeImpactedShots,
  clearShotReviewMark,
  getCharacterPrimaryLook,
  generateDeliverySummary,
  exportSeriesProfile,
  importSeriesProfile,
} from '../services/workspaceContext';
import { reconcileShot, selectShotVersion, shotStatus } from '../services/shotVersions';

export type DocPreviewKey = 'doc:script' | 'doc:media' | 'doc:prompts' | 'doc:edl';

interface Props {
  project: ProjectState;
  scope: WorkspaceScope | null;
  activeDoc?: DocPreviewKey | null;
  showTimeline?: boolean;
  onToggleTimeline?: () => void;
  onClearSelection?: () => void;
  onSelectScope?: (scope: WorkspaceScope) => void;
  updateProject: (update: (p: ProjectState) => ProjectState) => void;
  onOpen: () => void;
  compact?: boolean;
}

const button =
  'min-h-9 rounded-lg border border-white/10 bg-[#1a1a22] px-3 py-1.5 text-xs text-zinc-200 hover:bg-[#24242e] hover:border-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 disabled:opacity-50 transition-colors';
const kindLabels = { start: '首帧', end: '尾帧', video: '视频' };

export default function WorkspaceInspector({
  project,
  scope,
  activeDoc,
  showTimeline = false,
  onToggleTimeline,
  onClearSelection,
  onSelectScope,
  updateProject,
  onOpen,
  compact,
}: Props) {
  const shot = scope?.kind === 'shot' ? project.shots.find((s) => s.id === scope.id) : undefined;
  const character =
    scope?.kind === 'character'
      ? project.scriptData?.characters.find((c) => String(c.id) === scope.id)
      : undefined;
  const scene =
    scope?.kind === 'scene'
      ? project.scriptData?.scenes.find((s) => String(s.id) === scope.id)
      : undefined;

  const context = scope ? getWorkspaceContext(project, scope) : null;
  const [kind, setKind] = useState<ShotVersionKind>(shot?.interval?.videoUrl ? 'video' : 'start');
  const [compareId, setCompareId] = useState('');
  const [mediaError, setMediaError] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [reviewNoteInput, setReviewNoteInput] = useState('');
  const [showOverviewDetails, setShowOverviewDetails] = useState(false);
  const importFileRef = React.useRef<HTMLInputElement | null>(null);

  const versions = shot
    ? reconcileShot(shot, shot, project.scriptData).versions?.filter((v) => v.kind === kind) || []
    : [];
  const currentUrl =
    kind === 'video'
      ? shot?.interval?.videoUrl
      : shot?.keyframes.find((k) => k.type === kind)?.imageUrl;
  const comparison =
    versions.find((v) => v.id === compareId) || versions.find((v) => v.url !== currentUrl);
  const continuityPrompt = shot ? buildContinuityPrompt(project, shot) : '';

  const affectedShots = scope ? findAffectedShots(project, scope) : [];
  const checks = getProductionChecks(project);

  const adopt = () => {
    if (!shot || !comparison) return;
    updateProject((p) => ({
      ...p,
      shots: p.shots.map((s) =>
        s.id === shot.id ? selectShotVersion(reconcileShot(s, s, p.scriptData), comparison.id) : s
      ),
    }));
    setCompareId('');
    setMediaError('');
  };

  const handleMarkImpacted = () => {
    if (!scope) return;
    updateProject((p) => markScopeImpactedShots(p, scope, reviewNoteInput || undefined));
    setReviewNoteInput('');
  };

  const handleClearReview = (shotId: string) => {
    updateProject((p) => clearShotReviewMark(p, shotId));
  };

  const handleSetPrimaryVariation = (charId: string, varId?: string) => {
    updateProject((p) => {
      const chars = p.scriptData?.characters.map((c) =>
        String(c.id) === String(charId) ? { ...c, primaryVariationId: varId } : c
      );
      const updated = {
        ...p,
        scriptData: p.scriptData ? { ...p.scriptData, characters: chars || [] } : null,
      };
      return markScopeImpactedShots(
        updated,
        { kind: 'character', id: charId },
        '角色主定妆已更新，建议复核'
      );
    });
  };

  const handleCopySummary = async () => {
    const summary = generateDeliverySummary(project);
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleExportProfile = () => {
    const profile = exportSeriesProfile(project);
    const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title || '漫剧'}-系列设定包.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportProfile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.characters) || !Array.isArray(parsed.scenes)) {
        setMediaError('系列设定包格式无效：需包含 characters 与 scenes 数组');
        return;
      }
      updateProject((p) => importSeriesProfile(p, parsed));
      setMediaError('');
    } catch {
      setMediaError('导入系列设定包失败，请检查 JSON 文件格式');
    }
  };

  const moveShotInTimeline = (index: number, delta: -1 | 1, e: React.MouseEvent) => {
    e.stopPropagation();
    const target = index + delta;
    if (target < 0 || target >= project.shots.length) return;
    updateProject((p) => {
      const nextShots = [...p.shots];
      const [moved] = nextShots.splice(index, 1);
      nextShots.splice(target, 0, moved);
      return { ...p, shots: nextShots };
    });
  };

  const media = (url: string, title: string) =>
    kind === 'video' ? (
      <video
        key={url}
        src={url}
        controls
        preload="metadata"
        className="w-full max-h-[380px] bg-[#070709] rounded-xl border border-white/10 shadow-2xl"
        aria-label={title}
        onError={() => setMediaError('视频暂时无法播放，请检查素材是否仍可访问。')}
      />
    ) : (
      <img
        key={url}
        src={url}
        alt={title}
        className="w-full max-h-[380px] object-contain bg-[#070709] rounded-xl border border-white/10 shadow-2xl"
        onError={() => setMediaError('图片暂时无法显示，请检查素材是否仍可访问。')}
      />
    );

  const buildDocContent = (docKey: DocPreviewKey): { title: string; subtitle: string; body: string } => {
    const chars = project.scriptData?.characters || [];
    const scenes = project.scriptData?.scenes || [];
    if (docKey === 'doc:script') {
      return {
        title: `${project.visualStyle || '大风国色'}：创作简报与剧本.md`,
        subtitle: 'Skill 核心剧本与叙事大纲文档',
        body: [
          `# 《${project.title || '未命名漫剧'}》创作简报与剧本`,
          '',
          `- **题材类型**：${project.scriptData?.genre || '东方奇幻 / 短剧'}`,
          `- **视觉美学**：${project.visualStyle || '电影级胶片感'}`,
          `- **目标时长**：${project.targetDuration || '120s'}`,
          `- **对白语言**：${project.language || '中文'}`,
          '',
          `## 故事梗概 (Logline)`,
          project.scriptData?.logline || '暂无故事梗概，请在剧情创作或右侧助手补充。',
          '',
          `## 原始剧本正文`,
          project.rawScript?.trim() || '尚未输入原始剧本。',
        ].join('\n'),
      };
    }
    if (docKey === 'doc:media') {
      return {
        title: '媒体生成.md',
        subtitle: '视觉锚点、模型参数与跨镜头连续性规范',
        body: [
          `# 媒体生成与连续性规范`,
          '',
          `## 1. 角色身份主定妆锁定`,
          ...(chars.length
            ? chars.map((c) => {
                const primary = getCharacterPrimaryLook(c);
                return `- **${c.name}**（${c.gender || '未定'} · ${c.age || '未定'}）：采用主定妆「${primary.name}」${c.props?.length ? `，绑定专属道具：${c.props.join('、')}` : ''}${c.voiceProfile ? `，音色：${c.voiceProfile.name}` : ''}`;
              })
            : ['- 尚未建立角色定妆']),
          '',
          `## 2. 跨镜头物理连戏规则`,
          `- 相邻镜头自动继承上一镜头的**结束状态 (endState)**。`,
          `- 双人或多角色同框时，严格锁定左右站位构图（如左/右景深关系）与手持道具状态。`,
          `- 当上游角色主定妆或场景底图更新时，自动标记下游关联镜头为「待复核」，防止新旧穿帮素材混入成片。`,
        ].join('\n'),
      };
    }
    if (docKey === 'doc:prompts') {
      return {
        title: '提示词写作.md',
        subtitle: '角色、场景与分镜视觉提示词字典',
        body: [
          `# 提示词写作与视觉翻译清单`,
          '',
          `## 角色视觉提示词`,
          ...(chars.length
            ? chars.map((c) => `### ${c.name}\n${c.visualPrompt || c.personality || '未填写提示词'}`)
            : ['暂无角色提示词']),
          '',
          `## 场景空间提示词`,
          ...(scenes.length
            ? scenes.map((s) => `### ${s.location} (${s.time})\n${s.visualPrompt || s.atmosphere || '未填写提示词'}`)
            : ['暂无场景提示词']),
        ].join('\n'),
      };
    }
    return {
      title: '剪辑交付.md',
      subtitle: '成片剪辑决定清单 (EDL) 与混音规范',
      body: generateDeliverySummary(project),
    };
  };

  const docData = activeDoc ? buildDocContent(activeDoc) : null;

  return (
    <section
      aria-label="素材预览与镜头详情"
      className="min-w-0 flex-1 flex flex-col bg-[#111115] border-r border-white/[0.07] overflow-hidden select-none"
    >
      {/* Flova Center Stage Top Bar */}
      <div className="h-11 shrink-0 px-4 border-b border-white/[0.07] flex items-center justify-between gap-2 bg-[#141419]">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
            <Search size={14} className="text-zinc-400" />
            <span>预览</span>
          </div>
          { (scope || activeDoc) && (
            <>
              <span className="text-zinc-600">/</span>
              <span className="text-xs text-cyan-300 truncate font-medium">
                {activeDoc
                  ? docData?.title
                  : scope
                    ? `${{ shot: '镜头制作', character: '角色设定与定妆', scene: '场景设定' }[scope.kind]} · ${context?.title || project.title}`
                    : project.title}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onToggleTimeline && (
            <button
              type="button"
              onClick={onToggleTimeline}
              aria-pressed={showTimeline}
              className={`min-h-8 px-2.5 py-1 rounded-lg text-xs flex items-center gap-1.5 border transition-colors ${
                showTimeline
                  ? 'bg-cyan-500/15 text-cyan-200 border-cyan-400/40'
                  : 'bg-[#1c1c24] text-zinc-300 border-white/10 hover:bg-[#252530]'
              }`}
            >
              <Scissors size={12} />
              <span>时间线</span>
            </button>
          )}
          <button
            className="min-h-8 px-2.5 py-1 rounded-lg border border-white/10 bg-[#1c1c24] hover:bg-[#252530] text-xs text-zinc-200 flex items-center gap-1"
            onClick={handleCopySummary}
            title="复制整片剪辑决定清单 (EDL)"
          >
            <Copy size={12} />
            <span>{copiedSummary ? '已复制交付清单' : '复制交付清单'}</span>
          </button>
          <button
            className="min-h-8 px-2.5 py-1 rounded-lg border border-white/10 bg-[#1c1c24] hover:bg-[#252530] text-xs text-zinc-200 flex items-center gap-1"
            onClick={handleExportProfile}
            title="导出系列设定包供后续剧集复用"
          >
            <Download size={12} />
            <span>导出系列设定</span>
          </button>
          <button
            type="button"
            className="min-h-8 px-2.5 py-1 rounded-lg border border-white/10 bg-[#1c1c24] hover:bg-[#252530] text-xs text-zinc-200 flex items-center gap-1"
            onClick={() => importFileRef.current?.click()}
            title="导入已有系列设定包 (JSON)"
          >
            <Upload size={12} />
            <span>导入系列设定</span>
          </button>
          <input
            ref={importFileRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportProfile}
            className="hidden"
            aria-label="导入系列设定文件"
          />
          <button
            className="min-h-8 px-2.5 py-1 rounded-lg border border-cyan-400/30 bg-cyan-500/10 hover:bg-cyan-500/20 text-xs text-cyan-200 flex items-center gap-1 font-medium"
            onClick={onOpen}
          >
            <span>进入{shot ? '镜头制作' : scope ? '素材编辑' : '剧情创作'}</span>
            <ArrowRight size={12} aria-hidden="true" />
          </button>
          {(scope || activeDoc || showOverviewDetails) && onClearSelection && (
            <button
              type="button"
              onClick={() => {
                setShowOverviewDetails(false);
                onClearSelection();
              }}
              aria-label="关闭当前预览返回舞台"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/10 transition-colors"
              title="返回中心预览舞台"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Main Scrollable Stage Content */}
      <div className="flex-1 overflow-y-auto p-4 lg:p-6 select-text">
        {/* Case 1: Markdown Skill Document Preview */}
        {activeDoc && docData && (
          <div className="max-w-3xl mx-auto space-y-4">
            <div className="rounded-2xl border border-white/10 bg-[#16161d] p-5 shadow-xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
                    <FileText size={16} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-100">{docData.title}</h3>
                    <p className="text-[11px] text-zinc-400">{docData.subtitle}</p>
                  </div>
                </div>
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Skill Doc
                </span>
              </div>
              <pre className="text-xs text-zinc-200 whitespace-pre-wrap break-words font-sans leading-6 bg-[#0d0d11] p-4 rounded-xl border border-white/[0.06]">
                {docData.body}
              </pre>
            </div>
          </div>
        )}

        {/* Case 2: Character Inspector */}
        {!activeDoc && character && (
          <div className="space-y-6">
            {/* Character Header & Identity Card */}
            <div className="rounded-2xl border border-white/10 bg-[#16161d] p-4 shadow-lg">
              <div className="flex flex-wrap justify-between items-start gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded font-medium">
                      角色身份资产
                    </span>
                    <span className="text-xs text-cyan-300 font-mono">角色主版本</span>
                  </div>
                  <h3 className="text-lg font-semibold text-zinc-100 mt-1.5">{character.name}</h3>
                  <p className="text-xs text-zinc-400 mt-1">
                    {character.gender} · {character.age} · {character.personality}
                  </p>
                  {character.visualPrompt && (
                    <p className="text-xs text-zinc-300 mt-2 leading-5 bg-[#0e0e13] p-2.5 rounded-lg border border-white/[0.06]">
                      {character.visualPrompt}
                    </p>
                  )}
                </div>
                {character.props?.length ? (
                  <div className="text-right">
                    <span className="text-xs text-zinc-400">专属道具</span>
                    <div className="flex flex-wrap gap-1 mt-1 justify-end">
                      {character.props.map((p, i) => (
                        <span
                          key={i}
                          className="text-xs bg-[#20202a] px-2.5 py-1 rounded-md text-cyan-200 border border-white/10"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Editable Identity Assets: Props & Voice Profile */}
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-white/[0.06]">
                <label className="block text-[11px] text-zinc-400">
                  专属道具（顿号分隔）
                  <input
                    type="text"
                    value={character.props?.join('、') || ''}
                    placeholder="如：青竹油纸伞、白玉竹笛"
                    onChange={(e) => {
                      const props = e.target.value
                        .split(/[、,，]/)
                        .map((s) => s.trim())
                        .filter(Boolean);
                      updateProject((p) => ({
                        ...p,
                        scriptData: p.scriptData
                          ? {
                              ...p.scriptData,
                              characters: p.scriptData.characters.map((c) =>
                                String(c.id) === String(character.id) ? { ...c, props } : c
                              ),
                            }
                          : null,
                      }));
                    }}
                    className="mt-1 w-full rounded-lg bg-[#0d0d12] border border-white/15 px-2.5 py-1.5 text-xs text-zinc-100"
                  />
                </label>
                <label className="block text-[11px] text-zinc-400">
                  音色名称
                  <input
                    type="text"
                    value={character.voiceProfile?.name || ''}
                    placeholder="如：清冷御姐音"
                    onChange={(e) => {
                      const name = e.target.value;
                      updateProject((p) => ({
                        ...p,
                        scriptData: p.scriptData
                          ? {
                              ...p.scriptData,
                              characters: p.scriptData.characters.map((c) =>
                                String(c.id) === String(character.id)
                                  ? {
                                      ...c,
                                      voiceProfile: { ...c.voiceProfile, name },
                                    }
                                  : c
                              ),
                            }
                          : null,
                      }));
                    }}
                    className="mt-1 w-full rounded-lg bg-[#0d0d12] border border-white/15 px-2.5 py-1.5 text-xs text-zinc-100"
                  />
                </label>
                <label className="block text-[11px] text-zinc-400">
                  语调特征
                  <input
                    type="text"
                    value={character.voiceProfile?.tone || ''}
                    placeholder="如：沉静从容、尾音微凉"
                    onChange={(e) => {
                      const tone = e.target.value;
                      updateProject((p) => ({
                        ...p,
                        scriptData: p.scriptData
                          ? {
                              ...p.scriptData,
                              characters: p.scriptData.characters.map((c) =>
                                String(c.id) === String(character.id)
                                  ? {
                                      ...c,
                                      voiceProfile: {
                                        name: c.voiceProfile?.name || '默认音色',
                                        ...c.voiceProfile,
                                        tone,
                                      },
                                    }
                                  : c
                              ),
                            }
                          : null,
                      }));
                    }}
                    className="mt-1 w-full rounded-lg bg-[#0d0d12] border border-white/15 px-2.5 py-1.5 text-xs text-zinc-100"
                  />
                </label>
              </div>

              {/* Voice Reference Bar */}
              {character.voiceProfile && (
                <div className="mt-3 flex items-center gap-3 text-xs text-zinc-200 bg-[#0d0d12] p-3 rounded-xl border border-white/[0.07]">
                  <Volume2 size={15} className="text-emerald-400 shrink-0" />
                  <span>
                    音色设定：<strong>{character.voiceProfile.name}</strong> (
                    {character.voiceProfile.tone || '标准语调'})
                  </span>
                  <div className="flex items-center gap-0.5 ml-2 text-emerald-400/70" aria-hidden="true">
                    {[10, 18, 8, 22, 14, 24, 12, 16, 8, 19, 11].map((h, i) => (
                      <span
                        key={i}
                        style={{ height: `${h}px` }}
                        className="w-0.5 bg-emerald-400/75 rounded-full inline-block"
                      />
                    ))}
                  </div>
                  {character.voiceProfile.sampleUrl && (
                    <audio
                      src={character.voiceProfile.sampleUrl}
                      controls
                      className="h-7 ml-auto max-w-48"
                    />
                  )}
                </div>
              )}
            </div>

            {/* Look & Variation Candidates (Flova 4-Grid Style) */}
            <section className="rounded-2xl border border-white/10 bg-[#16161d] p-4">
              <div className="flex justify-between items-center mb-3">
                <div>
                  <h4 className="text-sm font-semibold text-zinc-100">
                    {character.name} | 定妆与服装变体候选
                  </h4>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    长片制作需选定一个主定妆作为各镜头的基础面貌与服装锚点
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {/* Base Look */}
                <div
                  className={`group relative rounded-xl border p-2 bg-[#0e0e13] transition-all ${
                    !character.primaryVariationId
                      ? 'border-cyan-400 ring-1 ring-cyan-400/60'
                      : 'border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="relative">
                    {character.referenceImage ? (
                      <img
                        src={character.referenceImage}
                        alt={character.name}
                        className="w-full h-36 object-contain rounded-lg bg-[#070709]"
                      />
                    ) : (
                      <div className="w-full h-36 bg-[#070709] rounded-lg flex items-center justify-center text-xs text-zinc-500">
                        无主参考图
                      </div>
                    )}
                    {!character.primaryVariationId && (
                      <span
                        className="absolute bottom-2 right-2 w-6 h-6 rounded-full bg-black/70 border border-rose-400/50 flex items-center justify-center text-rose-400 shadow"
                        title="当前主定妆"
                      >
                        <Heart size={12} fill="currentColor" />
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex justify-between items-center">
                    <span className="text-xs font-medium text-zinc-200">基础立绘 (默认)</span>
                    {!character.primaryVariationId ? (
                      <span className="text-[10px] bg-cyan-950 text-cyan-200 px-2 py-0.5 rounded border border-cyan-500/50">
                        主定妆
                      </span>
                    ) : (
                      <button
                        onClick={() => handleSetPrimaryVariation(character.id, undefined)}
                        className="text-[10px] text-cyan-300 hover:underline"
                      >
                        设为主定妆
                      </button>
                    )}
                  </div>
                </div>

                {/* Variations */}
                {character.variations.map((v) => {
                  const isPrimary = character.primaryVariationId === v.id;
                  return (
                    <div
                      key={v.id}
                      className={`group relative rounded-xl border p-2 bg-[#0e0e13] transition-all ${
                        isPrimary
                          ? 'border-cyan-400 ring-1 ring-cyan-400/60'
                          : 'border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="relative">
                        {v.referenceImage ? (
                          <img
                            src={v.referenceImage}
                            alt={v.name}
                            className="w-full h-36 object-contain rounded-lg bg-[#070709]"
                          />
                        ) : (
                          <div className="w-full h-36 bg-[#070709] rounded-lg flex items-center justify-center text-xs text-zinc-500">
                            无变体图片
                          </div>
                        )}
                        {isPrimary && (
                          <span
                            className="absolute bottom-2 right-2 w-6 h-6 rounded-full bg-black/70 border border-rose-400/50 flex items-center justify-center text-rose-400 shadow"
                            title="当前主定妆"
                          >
                            <Heart size={12} fill="currentColor" />
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex justify-between items-center">
                        <span className="text-xs font-medium text-zinc-200 truncate">{v.name}</span>
                        {isPrimary ? (
                          <span className="text-[10px] bg-cyan-950 text-cyan-200 px-2 py-0.5 rounded border border-cyan-500/50">
                            主定妆
                          </span>
                        ) : (
                          <button
                            onClick={() => handleSetPrimaryVariation(character.id, v.id)}
                            className="text-[10px] text-cyan-300 hover:underline"
                          >
                            设为主定妆
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Impact Tracking */}
            <section className="rounded-2xl border border-white/10 bg-[#16161d] p-4">
              <div className="flex justify-between items-center mb-2 flex-wrap gap-2">
                <h4 className="text-sm font-semibold text-zinc-100">
                  变更影响追踪 ({affectedShots.length} 个镜头引用)
                </h4>
                {affectedShots.length > 0 && (
                  <button
                    onClick={handleMarkImpacted}
                    className="text-xs text-amber-300 hover:text-amber-100 flex items-center gap-1 border border-amber-500/40 px-2.5 py-1 rounded-lg bg-amber-950/40"
                  >
                    <AlertTriangle size={12} />
                    一键标记引用镜头待复核
                  </button>
                )}
              </div>
              <p className="text-xs text-zinc-400 mb-3">
                当修改了角色的面貌、服装或道具设定后，标记受影响镜头可防止旧素材混入最终导出。
              </p>

              <div className="space-y-2">
                {affectedShots.map(({ shot: s, index }) => (
                  <div
                    key={s.id}
                    onClick={() => onSelectScope?.({ kind: 'shot', id: s.id })}
                    className="flex justify-between items-center bg-[#0e0e13] hover:bg-[#191922] cursor-pointer p-2.5 rounded-xl border border-white/[0.07] text-xs transition-colors"
                  >
                    <div>
                      <span className="font-semibold text-zinc-200">镜头 {index + 1}</span>
                      <span className="text-zinc-400 ml-2">{s.actionSummary.slice(0, 36)}...</span>
                    </div>
                    {s.mediaNeedsReview ? (
                      <span className="text-amber-300 bg-amber-950/80 px-2 py-0.5 rounded border border-amber-600">
                        待复核
                      </span>
                    ) : (
                      <span className="text-emerald-400">已就绪</span>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* Case 3: Scene Inspector */}
        {!activeDoc && scene && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-white/10 bg-[#16161d] p-4 shadow-lg">
              <span className="text-xs text-cyan-300 font-mono">场景空间设定</span>
              <h3 className="text-lg font-semibold text-zinc-100 mt-1">{scene.location}</h3>
              <p className="text-xs text-zinc-400 mt-1">
                {scene.time} · {scene.atmosphere}
              </p>
              {scene.referenceImage && (
                <div className="mt-4">
                  <img
                    src={scene.referenceImage}
                    alt={scene.location}
                    className="w-full max-h-[340px] object-contain rounded-xl bg-[#070709] border border-white/10"
                  />
                </div>
              )}
              {scene.visualPrompt && (
                <p className="text-xs text-zinc-300 mt-3 bg-[#0e0e13] p-3 rounded-xl border border-white/[0.06]">
                  {scene.visualPrompt}
                </p>
              )}
            </div>

            <section className="rounded-2xl border border-white/10 bg-[#16161d] p-4">
              <div className="flex justify-between items-center mb-2 flex-wrap gap-2">
                <h4 className="text-sm font-semibold text-zinc-100">
                  场景引用镜头 ({affectedShots.length} 个镜头)
                </h4>
                {affectedShots.length > 0 && (
                  <button
                    onClick={handleMarkImpacted}
                    className="text-xs text-amber-300 hover:text-amber-100 flex items-center gap-1 border border-amber-500/40 px-2.5 py-1 rounded-lg bg-amber-950/40"
                  >
                    <AlertTriangle size={12} />
                    一键标记引用镜头待复核
                  </button>
                )}
              </div>
              <div className="space-y-2">
                {affectedShots.map(({ shot: s, index }) => (
                  <div
                    key={s.id}
                    onClick={() => onSelectScope?.({ kind: 'shot', id: s.id })}
                    className="flex justify-between items-center bg-[#0e0e13] hover:bg-[#191922] cursor-pointer p-2.5 rounded-xl border border-white/[0.07] text-xs transition-colors"
                  >
                    <div>
                      <span className="font-semibold text-zinc-200">镜头 {index + 1}</span>
                      <span className="text-zinc-400 ml-2">{s.actionSummary.slice(0, 36)}...</span>
                    </div>
                    {s.mediaNeedsReview ? (
                      <span className="text-amber-300 bg-amber-950/80 px-2 py-0.5 rounded border border-amber-600">
                        待复核
                      </span>
                    ) : (
                      <span className="text-emerald-400">已就绪</span>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* Case 4: Shot Inspector & Version Comparison */}
        {!activeDoc && shot && (
          <div className="space-y-5">
            {shot.mediaNeedsReview && (
              <div className="rounded-xl border border-amber-500/50 bg-amber-950/40 p-3 flex flex-wrap justify-between items-center gap-2">
                <div className="flex items-center gap-2 text-xs text-amber-200">
                  <ShieldAlert size={16} className="text-amber-400 shrink-0" />
                  <span>
                    {shot.reviewNotes || '当前设定或引用的角色已发生变化，请复核已有素材。'}
                  </span>
                </div>
                <button
                  onClick={() => handleClearReview(shot.id)}
                  className="text-xs bg-[#14141a] hover:bg-[#1f1f29] text-zinc-200 border border-white/15 px-2.5 py-1.5 rounded-lg"
                >
                  确认保持现有素材（清除警告）
                </button>
              </div>
            )}

            {/* Shot Media Theater Box */}
            <div className="rounded-2xl border border-white/10 bg-[#16161d] p-4 shadow-lg">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex gap-1.5" aria-label="媒体类型">
                  {(['start', 'end', 'video'] as const).map((value) => (
                    <button
                      key={value}
                      aria-pressed={kind === value}
                      onClick={() => {
                        setKind(value);
                        setCompareId('');
                        setMediaError('');
                      }}
                      className={`${button} ${
                        kind === value
                          ? 'bg-cyan-500/15 text-cyan-200 border-cyan-400/50'
                          : 'text-zinc-300'
                      }`}
                    >
                      {value === 'video' ? (
                        <Film size={13} className="inline mr-1.5" aria-hidden="true" />
                      ) : (
                        <ImageIcon size={13} className="inline mr-1.5" aria-hidden="true" />
                      )}
                      {kindLabels[value]}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <span className="text-zinc-400">
                    运镜：<strong className="text-zinc-200">{shot.cameraMovement || '未设置'}</strong>
                    {shot.shotSize ? ` · ${shot.shotSize}` : ''}
                  </span>
                  <span>
                    {
                      {
                        generating: <span className="text-cyan-300">生成中...</span>,
                        failed: <span className="text-red-400">最近生成失败 (保留原素材)</span>,
                        ready: <span className="text-emerald-400">已有可用视频</span>,
                        pending: <span className="text-zinc-400">待制作</span>,
                      }[shotStatus(shot)]
                    }
                  </span>
                </div>
              </div>

              <div className={`grid gap-4 ${comparison && !compact ? 'xl:grid-cols-2' : ''}`}>
                <div>
                  <p className="text-xs text-cyan-200 mb-2 flex items-center gap-1.5">
                    <Heart size={12} className="text-rose-400" fill="currentColor" />
                    当前采用 · {kindLabels[kind]}
                  </p>
                  {currentUrl ? (
                    media(currentUrl, `当前${kindLabels[kind]}`)
                  ) : (
                    <div className="min-h-48 grid place-items-center rounded-xl border border-dashed border-white/15 bg-[#09090c] text-xs text-zinc-400 p-6 text-center">
                      <div>
                        <Film className="w-8 h-8 mx-auto mb-2 text-zinc-600" />
                        尚无{kindLabels[kind]}，可点击右上角「进入镜头制作」生成或上传。
                      </div>
                    </div>
                  )}
                </div>
                {comparison && (
                  <div>
                    <label className="text-xs text-zinc-300 block mb-2">
                      对照候选
                      <select
                        aria-label="选择对照版本"
                        value={comparison.id}
                        onChange={(e) => {
                          setCompareId(e.target.value);
                          setMediaError('');
                        }}
                        className="block w-full mt-1.5 min-h-9 rounded-lg bg-[#0d0d12] border border-white/15 p-2 text-xs text-zinc-100"
                      >
                        {versions
                          .filter((v) => v.url !== currentUrl)
                          .map((v, index) => (
                            <option key={v.id} value={v.id}>
                              候选 {index + 1} ·{' '}
                              {v.createdAt ? new Date(v.createdAt).toLocaleString() : '历史素材'}
                              {v.model ? ` · ${v.model}` : ''}
                            </option>
                          ))}
                      </select>
                    </label>
                    {media(comparison.url, `对照${kindLabels[kind]}`)}
                    <button
                      onClick={adopt}
                      disabled={shotStatus(shot) === 'generating'}
                      className={`${button} w-full mt-3 text-cyan-200 border-cyan-400/40 bg-cyan-500/10`}
                    >
                      <Check size={14} className="inline mr-2" aria-hidden="true" />
                      采用此版本
                    </button>
                    <p className="text-xs text-zinc-400 mt-2">
                      采用后用于当前镜头；视频选版同步进入预览和导出。
                    </p>
                    <details className="text-xs text-zinc-300 mt-2">
                      <summary className="cursor-pointer py-1.5">查看候选制作记录</summary>
                      <p className="whitespace-pre-wrap break-words leading-5 bg-[#0d0d12] p-2.5 rounded-lg mt-1">
                        {comparison.prompt || '未记录提示词'}
                      </p>
                      {comparison.inputs && (
                        <p className="mt-1.5 text-zinc-400">
                          参考：
                          {comparison.inputs.references.map((r) => r.label).join('、') ||
                            '未记录参考素材'}
                        </p>
                      )}
                    </details>
                  </div>
                )}
              </div>

              {mediaError && (
                <p role="alert" className="text-xs text-amber-200 mt-3">
                  {mediaError}
                </p>
              )}

              <p className="text-sm text-zinc-100 leading-6 mt-4 whitespace-pre-wrap break-words bg-[#0e0e13] p-3 rounded-xl border border-white/[0.06]">
                {shot.actionSummary}
              </p>

              {shot.dialogue && (
                <blockquote className="border-l-2 border-cyan-400 pl-3 text-xs text-zinc-200 whitespace-pre-wrap mt-3 bg-[#0e0e13] py-2 pr-3 rounded-r-xl">
                  <span className="text-[11px] text-zinc-400 block mb-0.5">台词对白：</span>
                  {shot.dialogue}
                </blockquote>
              )}
            </div>

            {/* Cross-Shot Continuity Editor */}
            <section className="rounded-2xl border border-white/10 bg-[#16161d] p-4">
              <h4 className="text-sm font-semibold text-zinc-100">跨镜头连续性与人物道具状态</h4>
              <p className="text-xs text-zinc-400 leading-5 mt-1">
                管理人物站位（如白蛇左、青蛇右）、服装湿态、专属道具与状态流转。下一镜头会自动读取本镜头结束状态。
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
                <label className="block text-xs text-zinc-300">
                  站位与构图
                  <input
                    type="text"
                    value={shot.continuity?.staging || ''}
                    placeholder="例如：白蛇在左侧靠窗，青蛇稍后居右"
                    disabled={shotStatus(shot) === 'generating'}
                    onChange={(e) => {
                      const staging = e.target.value;
                      updateProject((p) => ({
                        ...p,
                        shots: p.shots.map((s) =>
                          s.id === shot.id
                            ? { ...s, continuity: { ...s.continuity, staging } }
                            : s
                        ),
                      }));
                    }}
                    className="block w-full mt-1.5 rounded-lg border border-white/15 bg-[#0d0d12] px-3 py-2 text-xs text-zinc-100 focus-visible:outline-cyan-300"
                  />
                </label>

                <label className="block text-xs text-zinc-300">
                  道具状态与归属
                  <input
                    type="text"
                    value={shot.continuity?.propsInUse?.join('、') || ''}
                    placeholder="例如：白蛇持竹笛、断剑入袖；青蛇双短刀"
                    disabled={shotStatus(shot) === 'generating'}
                    onChange={(e) => {
                      const propsInUse = e.target.value
                        .split(/[、,，]/)
                        .map((s) => s.trim())
                        .filter(Boolean);
                      updateProject((p) => ({
                        ...p,
                        shots: p.shots.map((s) =>
                          s.id === shot.id
                            ? { ...s, continuity: { ...s.continuity, propsInUse } }
                            : s
                        ),
                      }));
                    }}
                    className="block w-full mt-1.5 rounded-lg border border-white/15 bg-[#0d0d12] px-3 py-2 text-xs text-zinc-100 focus-visible:outline-cyan-300"
                  />
                </label>
              </div>

              <div className="space-y-3 mt-3">
                {(
                  [
                    ['constraints', '必须保持', '例如：雨势和衣服湿态继承上一段，断剑不能复原'],
                    ['startState', '本镜头开始状态', '镜头开始时人物与道具的位置状态'],
                    ['endState', '本镜头结束状态', '镜头结束状态，下一镜头将自动继承'],
                  ] as const
                ).map(([field, label, placeholder]) => (
                  <label key={field} className="block text-xs text-zinc-300">
                    {label}
                    <textarea
                      value={shot.continuity?.[field] || ''}
                      placeholder={placeholder}
                      maxLength={1500}
                      rows={2}
                      disabled={shotStatus(shot) === 'generating'}
                      onChange={(e) => {
                        const value = e.target.value;
                        updateProject((p) => ({
                          ...p,
                          shots: p.shots.map((s) =>
                            s.id === shot.id
                              ? {
                                  ...s,
                                  continuity: { ...s.continuity, [field]: value },
                                }
                              : s
                          ),
                        }));
                      }}
                      className="block w-full mt-1.5 rounded-lg border border-white/15 bg-[#0d0d12] p-2.5 text-xs text-zinc-100 resize-y focus-visible:outline-cyan-300"
                    />
                  </label>
                ))}
              </div>

              {continuityPrompt && (
                <details className="text-xs text-zinc-300 mt-3">
                  <summary className="py-2 cursor-pointer text-cyan-300">
                    查看实际编译带入的连续性要求
                  </summary>
                  <p className="whitespace-pre-wrap leading-6 bg-[#0d0d12] p-3 rounded-xl border border-white/10">
                    {continuityPrompt}
                  </p>
                </details>
              )}
            </section>
          </div>
        )}

        {/* Referenced Media Strip for Scoped Object */}
        {!activeDoc && context && (
          <section className="mt-5 rounded-2xl border border-white/10 bg-[#16161d] p-4">
            <h4 className="text-sm font-semibold text-zinc-100">本次对象的参考素材</h4>
            <p className="text-xs text-zinc-400 mt-0.5">
              用于核对人物与场景；文字修改不会自动生成新图片或视频。
            </p>
            {context.references.length ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-3">
                {context.references.map((ref, index) => (
                  <figure
                    key={`${ref.label}-${index}`}
                    className="min-w-0 rounded-xl border border-white/10 bg-[#0d0d12] p-2"
                  >
                    <img
                      src={ref.url}
                      alt={ref.label}
                      loading="lazy"
                      className="w-full h-24 object-contain bg-[#070709] rounded-lg"
                    />
                    <figcaption className="text-[11px] text-zinc-300 mt-1.5 break-words text-center">
                      {ref.label}
                    </figcaption>
                  </figure>
                ))}
              </div>
            ) : (
              <p className="text-xs text-amber-200 mt-3">尚未设置参考图片，可进入素材编辑补充。</p>
            )}
          </section>
        )}

        {/* Case 5: Flova Signature Center Clapperboard Stage (When no specific scope/doc is selected) */}
        {!activeDoc && !scope && (
          <div className="h-full min-h-[420px] flex flex-col justify-between">
            {/* Iconic Flova Clapperboard + Neon "Creator" Centerpiece */}
            <div className="flex-1 flex flex-col items-center justify-center py-8">
              <div className="relative w-44 h-44 flex items-center justify-center">
                <div className="absolute inset-4 rounded-full bg-emerald-500/5 blur-2xl pointer-events-none" />
                <svg
                  viewBox="0 0 200 180"
                  className="w-40 h-36 drop-shadow-[0_14px_28px_rgba(0,0,0,0.85)]"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="boardBody" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#32323a" />
                      <stop offset="100%" stopColor="#18181d" />
                    </linearGradient>
                    <linearGradient id="neonScript" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#f97316" />
                      <stop offset="45%" stopColor="#84cc16" />
                      <stop offset="100%" stopColor="#10b981" />
                    </linearGradient>
                  </defs>
                  {/* Top Clapper Stick (Tilted) */}
                  <g transform="rotate(-14 60 58)">
                    <rect x="52" y="34" width="102" height="18" rx="4" fill="#27272f" />
                    <path d="M68 34 L82 34 L72 52 L58 52 Z" fill="#d4d4d8" opacity="0.85" />
                    <path d="M98 34 L112 34 L102 52 L88 52 Z" fill="#d4d4d8" opacity="0.85" />
                    <path d="M128 34 L142 34 L132 52 L118 52 Z" fill="#d4d4d8" opacity="0.85" />
                  </g>
                  {/* Lower Clapper Stick */}
                  <rect x="52" y="55" width="104" height="16" rx="3" fill="#23232b" />
                  <path d="M70 55 L84 55 L74 71 L60 71 Z" fill="#e4e4e7" opacity="0.85" />
                  <path d="M100 55 L114 55 L104 71 L90 71 Z" fill="#e4e4e7" opacity="0.85" />
                  <path d="M130 55 L144 55 L134 71 L120 71 Z" fill="#e4e4e7" opacity="0.85" />
                  {/* Clapperboard Base */}
                  <rect
                    x="52"
                    y="71"
                    width="104"
                    height="74"
                    rx="10"
                    fill="url(#boardBody)"
                    stroke="#3f3f46"
                    strokeWidth="1.5"
                  />
                  {/* Neon "Creator" Script Signature */}
                  <path
                    d="M32 126 C22 110, 48 92, 65 104 C54 118, 44 134, 68 128 C82 124, 92 114, 108 118 C124 122, 146 112, 178 106"
                    fill="none"
                    stroke="url(#neonScript)"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                  <text
                    x="66"
                    y="125"
                    fill="url(#neonScript)"
                    fontSize="22"
                    fontStyle="italic"
                    fontFamily="Georgia, serif"
                    opacity="0.95"
                  >
                    Creator
                  </text>
                </svg>
              </div>
              <p className="text-xs text-zinc-400 mt-2">
                从左侧「项目文件」选择文档、角色定妆、场景或分镜，在此处预览与精修
              </p>
            </div>

            {/* Compact Overview & Production Check Footer Card */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#16161d]/90 p-4 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-[#0e0e13] border border-white/[0.06] rounded-xl p-2.5">
                  <div className="text-[11px] text-zinc-400">角色资产</div>
                  <div className="text-base font-bold text-zinc-100 mt-0.5">
                    {project.scriptData?.characters.length || 0}
                  </div>
                </div>
                <div className="bg-[#0e0e13] border border-white/[0.06] rounded-xl p-2.5">
                  <div className="text-[11px] text-zinc-400">场景空间</div>
                  <div className="text-base font-bold text-zinc-100 mt-0.5">
                    {project.scriptData?.scenes.length || 0}
                  </div>
                </div>
                <div className="bg-[#0e0e13] border border-white/[0.06] rounded-xl p-2.5">
                  <div className="text-[11px] text-zinc-400">镜头进度</div>
                  <div className="text-base font-bold text-emerald-400 mt-0.5">
                    {project.shots.filter((s) => s.interval?.videoUrl).length} /{' '}
                    {project.shots.length}
                  </div>
                </div>
                <div className="bg-[#0e0e13] border border-white/[0.06] rounded-xl p-2.5">
                  <div className="text-[11px] text-zinc-400">待复核项</div>
                  <div className="text-base font-bold text-amber-300 mt-0.5">{checks.length}</div>
                </div>
              </div>

              {checks.length > 0 && (
                <details className="text-xs text-amber-200 bg-amber-950/25 border border-amber-500/30 rounded-xl p-2.5">
                  <summary className="cursor-pointer font-medium flex items-center justify-between">
                    <span>制片与连续性检查提示（{checks.length} 项）</span>
                    <span className="text-[11px] text-amber-300/80">点击展开</span>
                  </summary>
                  <ul className="mt-2 space-y-1.5 pl-4 list-disc text-amber-100/90">
                    {checks.map((c, idx) => (
                      <li key={idx}>{c.message}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Multi-Track Timeline Editor Drawer (`✂ 剪辑`) */}
      {showTimeline && (
        <div
          aria-label="项目剪辑时间线"
          className="h-56 shrink-0 border-t border-white/10 bg-[#0d0d11] flex flex-col select-none"
        >
          <div className="h-9 px-4 border-b border-white/[0.07] flex items-center justify-between text-xs bg-[#131318]">
            <div className="flex items-center gap-3">
              <span className="font-semibold text-zinc-200 flex items-center gap-1.5">
                <Scissors size={13} className="text-cyan-300" />
                多轨时间线编排
              </span>
              <span className="text-zinc-500 font-mono">
                {project.shots.filter((s) => s.interval?.videoUrl).length}/{project.shots.length} 镜头就绪
              </span>
            </div>
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={project.exportSettings?.subtitleEnabled ?? true}
                  onChange={(e) => {
                    const subtitleEnabled = e.target.checked;
                    updateProject((p) => ({
                      ...p,
                      exportSettings: { ...p.exportSettings, subtitleEnabled },
                    }));
                  }}
                  className="accent-cyan-400"
                />
                <span>烧录字幕</span>
              </label>
              <label className="flex items-center gap-2 text-[11px] text-zinc-300">
                <span>BGM 音量</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={project.exportSettings?.bgmVolume ?? 0.2}
                  onChange={(e) => {
                    const bgmVolume = parseFloat(e.target.value);
                    updateProject((p) => ({
                      ...p,
                      exportSettings: { ...p.exportSettings, bgmVolume },
                    }));
                  }}
                  className="w-20 accent-cyan-400"
                />
                <span className="font-mono text-[10px] text-cyan-200">
                  {Math.round((project.exportSettings?.bgmVolume ?? 0.2) * 100)}%
                </span>
              </label>
            </div>
          </div>

          <div className="flex-1 overflow-x-auto overflow-y-auto p-3 space-y-2">
            {/* Video Track */}
            <div className="flex items-center gap-2 min-w-max">
              <span className="w-16 shrink-0 text-[11px] text-zinc-400 font-mono">视频轨</span>
              {project.shots.length === 0 ? (
                <span className="text-xs text-zinc-500">暂无镜头片段</span>
              ) : (
                project.shots.map((s, idx) => {
                  const thumb =
                    s.keyframes?.find((k) => k.type === 'start')?.imageUrl;
                  const isSelected = scope?.kind === 'shot' && scope.id === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onSelectScope?.({ kind: 'shot', id: s.id })}
                      className={`w-36 h-16 rounded-lg border p-1.5 text-left flex flex-col justify-between relative overflow-hidden transition-all ${
                        isSelected
                          ? 'border-cyan-300 ring-1 ring-cyan-300 bg-[#1e1e28]'
                          : 'border-white/10 bg-[#16161d] hover:border-white/25'
                      }`}
                    >
                      {thumb && (
                        <img
                          src={thumb}
                          alt=""
                          className="absolute inset-0 w-full h-full object-cover opacity-35"
                        />
                      )}
                      <div className="relative flex items-center justify-between text-[10px] font-medium text-zinc-100">
                        <span>#{idx + 1}</span>
                        <div className="flex items-center gap-1">
                          {idx > 0 && (
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => moveShotInTimeline(idx, -1, e)}
                              className="px-1 rounded bg-black/60 hover:bg-cyan-500/30 text-zinc-300"
                              title="前移镜头"
                            >
                              ◀
                            </span>
                          )}
                          {idx < project.shots.length - 1 && (
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => moveShotInTimeline(idx, 1, e)}
                              className="px-1 rounded bg-black/60 hover:bg-cyan-500/30 text-zinc-300"
                              title="后移镜头"
                            >
                              ▶
                            </span>
                          )}
                          <span className="font-mono text-cyan-200">
                            {s.interval?.duration || 8}s
                          </span>
                        </div>
                      </div>
                      <div className="relative text-[10px] text-zinc-300 truncate">
                        {s.actionSummary}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Dialogue / Subtitle Track */}
            <div className="flex items-center gap-2 min-w-max">
              <span className="w-16 shrink-0 text-[11px] text-zinc-400 font-mono">台词轨</span>
              {project.shots.map((s, idx) => (
                <div
                  key={s.id}
                  onClick={() => onSelectScope?.({ kind: 'shot', id: s.id })}
                  className="w-36 h-7 rounded bg-[#181822] border border-white/[0.07] px-2 flex items-center text-[10px] text-zinc-300 truncate cursor-pointer hover:border-cyan-400/40"
                >
                  {s.dialogue ? `💬 ${s.dialogue}` : `#${idx + 1} (无对白)`}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
