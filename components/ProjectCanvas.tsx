import React, { useMemo, useRef, useState } from 'react';
import {
  List,
  LayoutGrid,
  Network,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Scissors,
  MessageSquare,
  Upload,
  Folder,
  ChevronDown,
  ChevronRight,
  FileText,
  Search,
  Plus,
  MoreHorizontal,
  Heart,
  Film,
  Sparkles,
  Map as MapIcon,
  Link2,
  MousePointer,
  Hand,
  Wand2,
  PanelRightClose,
  Eye,
} from 'lucide-react';
import type { ProjectState, WorkspaceScope } from '../types';
import CanvasAgent from './CanvasAgent';
import WorkspaceInspector, { type DocPreviewKey } from './WorkspaceInspector';
import {
  getProductionChecks,
  getCharacterPrimaryLook,
  markScopeImpactedShots,
} from '../services/workspaceContext';
import {
  buildProjectCanvas,
  moveCanvasNode,
  NODE_WIDTH,
  NODE_HEIGHT,
  type CanvasNode,
} from '../services/projectCanvas';
import { getDirectorSkillById } from '../services/directorSkills';
import { makeCinemaSvgPoster } from '../services/demoProject';
import { useStudioTheme } from '../services/theme';
import { Sun, Moon } from 'lucide-react';

type Stage = 'script' | 'assets' | 'director' | 'export';
interface Props {
  project: ProjectState;
  updateProject: (update: (p: ProjectState) => ProjectState) => void;
  onOpen: (stage: Stage, node?: CanvasNode) => void;
  onOpenDirectorSkills?: () => void;
  onOpenModelConfig?: () => void;
  onLoadDemoProject?: () => void;
}
const labels = { script: '故事', character: '角色', scene: '场景', shot: '镜头' };
const destination = (node: CanvasNode): Stage =>
  node.kind === 'script' ? 'script' : node.kind === 'shot' ? 'director' : 'assets';

export default function ProjectCanvas({
  project,
  updateProject,
  onOpen,
  onOpenDirectorSkills,
  onOpenModelConfig,
  onLoadDemoProject,
}: Props) {
  const graph = useMemo(() => buildProjectCanvas(project), [project]);
  const [selected, setSelected] = useState<string | null>(
    project.shots[0] ? `shot:${project.shots[0].id}` : null
  );
  const [activeDoc, setActiveDoc] = useState<DocPreviewKey | null>(null);
  const [zoom, setZoom] = useState(0.95);
  const [theme, , toggleTheme] = useStudioTheme();
  // 默认直接进入无限分镜画布视图 (MiniMax Design / Flova 主工作台模式)
  const [view, setView] = useState<'list' | 'grid' | 'canvas'>('canvas');
  const [panel, setPanel] = useState<'preview' | 'assistant'>('preview');
  const [showTimeline, setShowTimeline] = useState(false);
  const [showAssistantColumn, setShowAssistantColumn] = useState(true);
  const [showInspectorDrawer, setShowInspectorDrawer] = useState(false);
  const [showMinimap, setShowMinimap] = useState(true);
  const [showEdges, setShowEdges] = useState(true);
  const [canvasTool, setCanvasTool] = useState<'select' | 'pan'>('select');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [gridFilter, setGridFilter] = useState<'all' | 'character' | 'scene' | 'shot'>('all');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [expandedText, setExpandedText] = useState<Record<string, boolean>>({});

  const activeDirector = project.directorSkillId
    ? getDirectorSkillById(project.directorSkillId)
    : getDirectorSkillById('zhang-yimou-color-ritual');

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const panDrag = useRef<{
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);

  const drag = useRef<{
    key: string;
    startX: number;
    startY: number;
    origin: { x: number; y: number };
    moved: boolean;
  } | null>(null);
  const [preview, setPreview] = useState<{
    key: string;
    position: { x: number; y: number };
  } | null>(null);

  const nodes = graph.nodes.map((node) =>
    preview?.key === node.key ? { ...node, position: preview.position } : node
  );
  const byKey = new Map(nodes.map((node) => [node.key, node]));
  const docRowY = Math.max(440, ...nodes.map((n) => n.position.y + NODE_HEIGHT + 56));
  const width = Math.max(1360, ...nodes.map((n) => n.position.x + NODE_WIDTH + 100));
  const height = Math.max(820, docRowY + 290);
  const openNode = selected ? byKey.get(selected) : undefined;
  const scope: WorkspaceScope | null =
    openNode && openNode.kind !== 'script'
      ? { kind: openNode.kind, id: openNode.key.slice(openNode.kind.length + 1) }
      : null;
  const checks = getProductionChecks(project);

  const selectNode = (key: string, openDrawer = true) => {
    setActiveDoc(null);
    setSelected(key);
    setPanel('preview');
    if (openDrawer) setShowInspectorDrawer(true);
  };

  const selectScope = (nextScope: WorkspaceScope | null) => {
    setActiveDoc(null);
    if (!nextScope) {
      setSelected(null);
      return;
    }
    setSelected(`${nextScope.kind}:${nextScope.id}`);
    setPanel('preview');
    setShowInspectorDrawer(true);
  };

  const selectDoc = (docKey: DocPreviewKey) => {
    setSelected('script');
    setActiveDoc(docKey);
    setPanel('preview');
    setShowInspectorDrawer(true);
  };

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSetPrimaryVariation = (charId: string, varId?: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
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

  const move = (key: string, position: { x: number; y: number }) =>
    updateProject((p) => moveCanvasNode(p, key, position));

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>, node: CanvasNode) => {
    if (event.button !== 0 || canvasTool === 'pan') return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      key: node.key,
      startX: event.clientX,
      startY: event.clientY,
      origin: node.position,
      moved: false,
    };
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = (event.clientX - d.startX) / zoom,
      dy = (event.clientY - d.startY) / zoom;
    if (Math.abs(dx) + Math.abs(dy) < 4 && !d.moved) return;
    d.moved = true;
    setPreview({
      key: d.key,
      position: { x: Math.max(0, d.origin.x + dx), y: Math.max(0, d.origin.y + dy) },
    });
  };
  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    if (d.moved) {
      const dx = (event.clientX - d.startX) / zoom,
        dy = (event.clientY - d.startY) / zoom;
      move(d.key, { x: Math.max(0, d.origin.x + dx), y: Math.max(0, d.origin.y + dy) });
    } else selectNode(d.key, true);
    drag.current = null;
    setPreview(null);
  };

  const characters = project.scriptData?.characters || [];
  const scenes = project.scriptData?.scenes || [];
  const q = searchQuery.trim().toLowerCase();

  const filteredCharacters = q
    ? characters.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.visualPrompt || '').toLowerCase().includes(q) ||
          (c.personality || '').toLowerCase().includes(q)
      )
    : characters;

  const filteredScenes = q
    ? scenes.filter(
        (s) =>
          s.location.toLowerCase().includes(q) ||
          (s.atmosphere || '').toLowerCase().includes(q) ||
          (s.visualPrompt || '').toLowerCase().includes(q)
      )
    : scenes;

  const filteredShots = q
    ? project.shots.filter(
        (s, i) =>
          `镜头 ${i + 1}`.includes(q) ||
          s.actionSummary.toLowerCase().includes(q) ||
          (s.dialogue || '').toLowerCase().includes(q)
      )
    : project.shots;

  // 为没有图片的节点自动生成电影感 SVG 预览图，确保画布上每一张卡片都有高质量视觉画面
  const getNodeVisualThumb = (node: CanvasNode): string => {
    if (node.image) return node.image;
    if (node.kind === 'script') {
      return makeCinemaSvgPoster({
        title: project.title || '项目总剧本',
        subtitle: project.scriptData?.logline || '东方电影美学叙事弧线与分镜主控剧本',
        tag: 'STORYBOARD MASTER',
        bgStart: '#0f172a',
        bgMid: '#1e1b4b',
        bgEnd: '#090d16',
        accent: '#38bdf8',
        silhouette: 'bridge',
      });
    }
    if (node.kind === 'character') {
      return makeCinemaSvgPoster({
        title: node.title,
        subtitle: node.description || '角色主定妆与多服装锚点',
        tag: 'CHARACTER LOOK',
        bgStart: '#090d16',
        bgMid: '#172554',
        bgEnd: '#020617',
        accent: '#34d399',
        silhouette: 'heroine',
      });
    }
    if (node.kind === 'scene') {
      return makeCinemaSvgPoster({
        title: node.title,
        subtitle: node.description || '场景空间轴线与光影氛围锚点',
        tag: 'SCENE ANCHOR',
        bgStart: '#1e1b4b',
        bgMid: '#31102f',
        bgEnd: '#09090b',
        accent: '#f59e0b',
        silhouette: 'tower',
      });
    }
    return makeCinemaSvgPoster({
      title: node.title,
      subtitle: node.description || '分镜关键帧与动态运镜区间',
      tag: 'SHOT FRAME · 0:06',
      bgStart: '#090d16',
      bgMid: '#1e293b',
      bgEnd: '#020617',
      accent: '#a855f7',
      silhouette: 'duel',
    });
  };

  // 画布底部的 4 张 Markdown 规范大卡片（1:1 还原参考图中的 `使用说明.md`、`制作计划.md`、`站位记忆.md`、`分镜列表.md`）
  const canvasMarkdownCards: {
    key: DocPreviewKey;
    filename: string;
    badge: string;
    heading: string;
    lines: string[];
  }[] = [
    {
      key: 'doc:media',
      filename: '使用说明.md',
      badge: '导演美学规范',
      heading: `${activeDirector.directorName} · ${activeDirector.name}`,
      lines: [
        `• 色彩与光影：${activeDirector.colorAndLightingSignature}`,
        `• 机位与构图：${activeDirector.cameraAndBlockingRules}`,
        `• 角色防撞脸：${activeDirector.characterCastingRules}`,
        `• 禁忌约束：${activeDirector.negativeConstraints}`,
      ],
    },
    {
      key: 'doc:script',
      filename: '制作计划.md',
      badge: '5 阶段总控',
      heading: `《${project.title || '未命名漫剧'}》制作计划`,
      lines: [
        `• 叙事主线：${project.scriptData?.logline || '使用右侧助手一键拆解角色、场景与分镜。'}`,
        `• 阶段 1~2：剧本结构化拆解 + ${characters.length} 位角色定妆 + ${scenes.length} 处场景锚定`,
        `• 阶段 3~4：${project.shots.length} 组镜头首尾关键帧与动态视频区间生成`,
        `• 阶段 5：角色音色配音、环境声压限与成片 MP4 导出`,
      ],
    },
    {
      key: 'doc:prompts',
      filename: '站位记忆.md',
      badge: '轴线与连续性',
      heading: '空间站位记忆与 180° 轴线锁定',
      lines:
        project.shots.length > 0
          ? project.shots.slice(0, 4).map((sh, idx) => {
              const st = sh.continuity?.staging || '默认中心轴线构图';
              const props = sh.continuity?.propsInUse?.length
                ? ` [${sh.continuity.propsInUse.join('、')}]`
                : '';
              return `• 镜头 0${idx + 1}：${st}${props}`;
            })
          : [
              '• 轴线准则：同场双人对峙严格锁定左/右三分位，禁止越轴跳切',
              '• 服装连续：跨镜头自动继承角色 Primary Look 主定妆与战损状态',
              '• 道具追踪：随身兵器与法器在首尾帧间保持持握状态一致',
            ],
    },
    {
      key: 'doc:edl',
      filename: '分镜列表.md',
      badge: `共 ${project.shots.length} 镜`,
      heading: '工业化分镜与时长节奏表 (EDL)',
      lines:
        project.shots.length > 0
          ? project.shots.slice(0, 4).map((sh, idx) => {
              const dur = sh.interval?.duration || activeDirector.avgShotSeconds || 6;
              return `• sg_00${idx + 1}.mp4 (${dur}s | ${sh.cameraMovement || '固定'})：${sh.actionSummary}`;
            })
          : [
              '• 尚无分镜条目，可点击底部「✨ 示范工程」或右侧助手一键生成',
            ],
    },
  ];

  return (
    <div className="creation-workspace relative h-full min-h-0 flex flex-col bg-[#0b0b0e] text-zinc-100 select-none">
      {/* Top Studio Header Bar (MiniMax Design / Flova Style) */}
      <header className="shrink-0 h-13 border-b border-white/[0.08] bg-[#111116] pl-4 pr-24 py-2 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          {/* 3-View Segmented Pill Group (`画布 | 宫格 | 列表`) */}
          <div className="flex items-center bg-[#181822] p-0.5 rounded-xl border border-white/[0.08]">
            <button
              onClick={() => setView('canvas')}
              aria-pressed={view === 'canvas'}
              className={`min-h-8 rounded-lg px-2.5 py-1 text-xs flex items-center gap-1.5 transition-colors ${
                view === 'canvas'
                  ? 'bg-[#282838] text-white font-semibold shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Network size={13} aria-hidden="true" />
              画布
            </button>
            <button
              onClick={() => setView('grid')}
              aria-pressed={view === 'grid'}
              className={`min-h-8 rounded-lg px-2.5 py-1 text-xs flex items-center gap-1.5 transition-colors ${
                view === 'grid'
                  ? 'bg-[#282838] text-white font-semibold shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <LayoutGrid size={13} aria-hidden="true" />
              宫格
            </button>
            <button
              onClick={() => setView('list')}
              aria-pressed={view === 'list'}
              className={`min-h-8 rounded-lg px-2.5 py-1 text-xs flex items-center gap-1.5 transition-colors ${
                view === 'list'
                  ? 'bg-[#282838] text-white font-semibold shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <List size={13} aria-hidden="true" />
              列表
            </button>
          </div>

          <span className="text-zinc-700 text-xs">|</span>

          <h2 className="text-sm font-semibold text-zinc-100 truncate max-w-[200px]">
            {project.title || '创作工作台'}
          </h2>

          {/* 当前挂载的导演美学 Skill 快捷胶囊 */}
          {onOpenDirectorSkills && (
            <button
              type="button"
              onClick={onOpenDirectorSkills}
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/30 text-amber-200 text-xs transition-colors"
              title="点击切换 20 位中外电影大师美学 Skill"
            >
              <Sparkles size={12} className="text-amber-400" />
              <span>导演美学：{activeDirector.directorName}</span>
            </button>
          )}
        </div>

        {/* Right Canvas Controls (`缩放 95%` + `小地图` + `详情抽屉` + `剪辑 / 对话` + `导出`) */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Zoom & Canvas Pill Bar (Matching `27% ⊞ 🔗 🗺️ 小地图` in reference screenshot) */}
          <div className="hidden xl:flex items-center bg-[#181822] px-2 py-1 rounded-xl border border-white/[0.08] gap-1.5 text-xs">
            <button
              onClick={() => setZoom((v) => Math.max(0.5, Math.round((v - 0.1) * 10) / 10))}
              className="p-1 text-zinc-400 hover:text-white"
              aria-label="缩小画布"
            >
              <ZoomOut size={13} />
            </button>
            <span className="text-[11px] font-mono text-zinc-200 min-w-[38px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={() => setZoom((v) => Math.min(1.5, Math.round((v + 0.1) * 10) / 10))}
              className="p-1 text-zinc-400 hover:text-white"
              aria-label="放大画布"
            >
              <ZoomIn size={13} />
            </button>
            <button
              onClick={() => setZoom(0.95)}
              className="p-1 text-zinc-400 hover:text-white"
              aria-label="重置画布缩放"
              title="适应画布"
            >
              <RotateCcw size={12} />
            </button>
            <span className="h-3.5 w-[1px] bg-white/10 mx-0.5" />
            <button
              type="button"
              onClick={() => setShowEdges((v) => !v)}
              className={`p-1 rounded-md transition-colors ${
                showEdges ? 'text-cyan-300 bg-cyan-500/15' : 'text-zinc-500 hover:text-zinc-200'
              }`}
              title="显示/隐藏节点连线"
            >
              <Link2 size={13} />
            </button>
            <button
              type="button"
              onClick={() => setShowMinimap((v) => !v)}
              className={`px-2 py-0.5 rounded-md flex items-center gap-1 text-[11px] transition-colors ${
                showMinimap ? 'text-cyan-200 bg-cyan-500/15' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <MapIcon size={12} />
              <span>小地图</span>
            </button>
          </div>

          {/* `详情`、`剪辑` & `对话` Toggles */}
          <div className="flex items-center bg-[#181822] p-0.5 rounded-xl border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setShowInspectorDrawer((v) => !v)}
              aria-pressed={showInspectorDrawer}
              className={`min-h-8 rounded-lg px-2.5 py-1 text-xs flex items-center gap-1.5 transition-colors ${
                showInspectorDrawer
                  ? 'bg-[#282838] text-cyan-200 font-medium'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Eye size={13} aria-hidden="true" />
              详情
            </button>
            <button
              type="button"
              onClick={() => {
                setShowTimeline((v) => !v);
                setShowInspectorDrawer(true);
              }}
              aria-pressed={showTimeline}
              className={`min-h-8 rounded-lg px-2.5 py-1 text-xs flex items-center gap-1.5 transition-colors ${
                showTimeline
                  ? 'bg-[#282838] text-cyan-200 font-medium'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Scissors size={13} aria-hidden="true" />
              剪辑
            </button>
            <button
              type="button"
              onClick={() => setShowAssistantColumn((v) => !v)}
              aria-pressed={showAssistantColumn}
              className={`min-h-8 rounded-lg px-2.5 py-1 text-xs flex items-center gap-1.5 transition-colors ${
                showAssistantColumn
                  ? 'bg-[#282838] text-white font-medium'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <MessageSquare size={13} aria-hidden="true" />
              对话
            </button>
          </div>

          {/* Dual Theme Quick Switcher (白色 / 暗色) */}
          <button
            type="button"
            onClick={toggleTheme}
            className="min-h-8 rounded-xl px-2.5 py-1.5 bg-[#181822] hover:bg-[#282838] border border-white/[0.08] text-zinc-200 text-xs font-medium flex items-center gap-1.5 transition-colors"
            title="切换「清爽白色」与「柔和暗色」主题"
          >
            {theme === "light" ? (
              <>
                <Sun size={13} className="text-amber-500" />
                <span>白色主题</span>
              </>
            ) : (
              <>
                <Moon size={13} className="text-cyan-300" />
                <span>柔和暗色</span>
              </>
            )}
          </button>

          {/* Export Button */}
          <button
            onClick={() => onOpen('export')}
            className="min-h-8 rounded-xl px-3 py-1.5 bg-[#1e1e2a] hover:bg-[#282838] border border-white/15 text-zinc-100 text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <Upload size={13} aria-hidden="true" />
            检查与导出
          </button>
        </div>
      </header>

      {/* Quick Object Index Bar (`nav aria-label="项目素材"`) - 保持无障碍与单测契约，同时提供全画布快速定位 */}
      <nav
        aria-label="项目素材"
        className="shrink-0 h-10 overflow-x-auto overflow-y-hidden border-b border-white/[0.06] bg-[#0e0e13] px-4 flex items-center justify-between gap-3"
      >
        <div className="flex gap-1.5 items-center min-w-max">
          {nodes.map((node) => (
            <button
              key={node.key}
              aria-pressed={selected === node.key && !activeDoc}
              onClick={() => selectNode(node.key, view !== 'canvas')}
              onDoubleClick={() => selectNode(node.key, true)}
              className={`min-h-7 text-left rounded-lg border px-2.5 py-0.5 text-[11px] flex items-center gap-1.5 transition-colors ${
                selected === node.key && !activeDoc
                  ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-100 font-medium'
                  : 'border-white/[0.07] bg-[#16161f] text-zinc-300 hover:bg-[#20202c]'
              }`}
            >
              <span className="text-[10px] opacity-60">{labels[node.kind]}</span>
              <span className="truncate max-w-[110px]">{node.title}</span>
              {node.missing.length > 0 && (
                <span className="text-[10px] text-amber-300 ml-0.5">缺少引用</span>
              )}
            </button>
          ))}
        </div>

        <div className="hidden lg:flex items-center gap-2 shrink-0 text-[11px] text-zinc-400">
          <span>
            {characters.length} 角色 · {scenes.length} 场景 · {project.shots.length} 镜头
          </span>
          {checks.length > 0 && (
            <span className="text-amber-300/90 font-mono">· {checks.length} 项待完善</span>
          )}
        </div>
      </nav>

      {/* Mobile / Narrow Switcher */}
      <div className="lg:hidden flex gap-2 p-2 border-b border-white/10 bg-[#101014]">
        <button
          className="min-h-9 flex-1 rounded-lg border border-white/10 text-xs"
          aria-pressed={panel === 'preview'}
          onClick={() => setPanel('preview')}
        >
          素材与画布
        </button>
        <button
          className="min-h-9 flex-1 rounded-lg border border-white/10 text-xs"
          aria-pressed={panel === 'assistant'}
          onClick={() => setPanel('assistant')}
        >
          制作助手
        </button>
      </div>

      {/* Main Studio Workspace: Center Stage (`flex-1`) + Optional Slide-over Inspector + Right Agent (`w-[390px]`) */}
      <div className="flex flex-1 min-h-0 min-w-0 overflow-hidden relative">
        {/* CENTER STAGE */}
        <div
          className={`${
            panel === 'preview' ? 'flex' : 'hidden'
          } lg:flex min-w-0 flex-1 flex-col xl:flex-row overflow-hidden relative bg-[#0b0b0e]`}
        >
          {/* VIEW 1: `画布` (Full-Bleed MiniMax Design / Flova Infinite Canvas) */}
          {view === 'canvas' && (
            <div className="relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden bg-[#0b0b0e]">
              {/* Dot-Grid Infinite Canvas Viewport */}
              <div
                ref={viewportRef}
                onPointerDown={(e) => {
                  if (e.button !== 0 || !viewportRef.current) return;
                  if (canvasTool === 'pan' || e.target === e.currentTarget) {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    panDrag.current = {
                      startX: e.clientX,
                      startY: e.clientY,
                      scrollLeft: viewportRef.current.scrollLeft,
                      scrollTop: viewportRef.current.scrollTop,
                    };
                  }
                }}
                onPointerMove={(e) => {
                  if (!panDrag.current || !viewportRef.current) return;
                  viewportRef.current.scrollLeft =
                    panDrag.current.scrollLeft - (e.clientX - panDrag.current.startX);
                  viewportRef.current.scrollTop =
                    panDrag.current.scrollTop - (e.clientY - panDrag.current.startY);
                }}
                onPointerUp={() => {
                  panDrag.current = null;
                }}
                onPointerCancel={() => {
                  panDrag.current = null;
                }}
                className={`relative flex-1 overflow-auto bg-[#0b0b0e] bg-[radial-gradient(rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:24px_24px] ${
                  canvasTool === 'pan' ? 'cursor-grab active:cursor-grabbing' : ''
                }`}
              >
                <div
                  style={{
                    width: width * zoom,
                    height: height * zoom,
                    position: 'relative',
                  }}
                >
                  <div
                    style={{
                      width,
                      height,
                      transform: `scale(${zoom})`,
                      transformOrigin: 'top left',
                      position: 'relative',
                    }}
                  >
                    {/* SVG Bezier Connection Lines */}
                    {showEdges && (
                      <svg
                        width={width}
                        height={height}
                        className="absolute inset-0 pointer-events-none"
                        aria-hidden="true"
                      >
                        <defs>
                          <linearGradient id="edge-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.45" />
                            <stop offset="100%" stopColor="#a855f7" stopOpacity="0.55" />
                          </linearGradient>
                        </defs>
                        {graph.edges.map((edge, i) => {
                          const a = byKey.get(edge.from),
                            b = byKey.get(edge.to);
                          if (!a || !b) return null;
                          const x1 = a.position.x + NODE_WIDTH,
                            y1 = a.position.y + NODE_HEIGHT / 2,
                            x2 = b.position.x,
                            y2 = b.position.y + NODE_HEIGHT / 2,
                            mid = (x1 + x2) / 2;
                          return (
                            <path
                              key={`${edge.from}-${edge.to}-${i}`}
                              d={`M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`}
                              fill="none"
                              stroke="url(#edge-grad)"
                              strokeWidth="2"
                            />
                          );
                        })}
                      </svg>
                    )}

                    {/* Visual Media Node Cards (`故事 / 角色 / 场景 / 镜头`) */}
                    {nodes.map((node, nodeIdx) => {
                      const thumbUrl = getNodeVisualThumb(node);
                      const isSelected = selected === node.key && !activeDoc;
                      const shotObj =
                        node.kind === 'shot'
                          ? project.shots.find((s) => `shot:${s.id}` === node.key)
                          : undefined;
                      const durationSec =
                        shotObj?.interval?.duration || activeDirector.avgShotSeconds || 6;
                      const fileBadge =
                        node.kind === 'shot'
                          ? `sg_00${project.shots.findIndex((s) => `shot:${s.id}` === node.key) + 1}.mp4`
                          : node.kind === 'character'
                            ? `char_0${nodeIdx}.png`
                            : node.kind === 'scene'
                              ? `scene_0${nodeIdx}.png`
                              : 'story_master.md';

                      return (
                        <div
                          key={node.key}
                          role="button"
                          tabIndex={0}
                          aria-label={`${labels[node.kind]}：${node.title}。回车查看，方向键移动`}
                          onPointerDown={(e) => onPointerDown(e, node)}
                          onPointerMove={onPointerMove}
                          onPointerUp={onPointerUp}
                          onDoubleClick={() => onOpen(destination(node), node)}
                          onPointerCancel={() => {
                            drag.current = null;
                            setPreview(null);
                          }}
                          onLostPointerCapture={() => {
                            drag.current = null;
                            setPreview(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              selectNode(node.key, true);
                            }
                            const delta: Record<string, [number, number]> = {
                              ArrowLeft: [-10, 0],
                              ArrowRight: [10, 0],
                              ArrowUp: [0, -10],
                              ArrowDown: [0, 10],
                            };
                            if (delta[e.key]) {
                              e.preventDefault();
                              move(node.key, {
                                x: Math.max(0, node.position.x + delta[e.key][0]),
                                y: Math.max(0, node.position.y + delta[e.key][1]),
                              });
                            }
                          }}
                          style={{
                            position: 'absolute',
                            left: node.position.x,
                            top: node.position.y,
                            width: NODE_WIDTH,
                            height: NODE_HEIGHT,
                            touchAction: 'none',
                          }}
                          className={`group cursor-grab active:cursor-grabbing rounded-2xl overflow-hidden border bg-[#15151e] shadow-2xl shadow-black/70 transition-shadow focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 ${
                            isSelected
                              ? 'border-cyan-400 ring-2 ring-cyan-400/30'
                              : 'border-white/[0.12] hover:border-white/30'
                          }`}
                        >
                          {/* Top File & Kind Header */}
                          <div className="px-3 py-1.5 border-b border-white/[0.08] flex items-center justify-between text-[11px] bg-[#1b1b26]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  node.kind === 'shot'
                                    ? 'bg-purple-400'
                                    : node.kind === 'character'
                                      ? 'bg-emerald-400'
                                      : node.kind === 'scene'
                                        ? 'bg-cyan-400'
                                        : 'bg-amber-400'
                                }`}
                              />
                              <span className="font-semibold text-zinc-100 truncate">
                                {labels[node.kind]} · {node.title}
                              </span>
                            </div>
                            <span className="text-[10px] font-mono text-zinc-400 shrink-0 ml-1">
                              {fileBadge}
                            </span>
                          </div>

                          {/* 16:9 Cinema Frame Preview */}
                          <div className="relative w-full h-[92px] bg-[#09090d] overflow-hidden">
                            <img
                              src={thumbUrl}
                              alt={`${node.title}参考图`}
                              draggable={false}
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                            />
                            {node.kind === 'shot' && (
                              <span className="absolute bottom-1.5 right-2 px-1.5 py-0.5 rounded bg-black/80 border border-white/15 text-[10px] font-mono text-zinc-100">
                                0:0{durationSec}
                              </span>
                            )}
                            {node.missing.length > 0 && (
                              <span className="absolute top-1.5 right-2 px-1.5 py-0.5 rounded bg-amber-950/90 border border-amber-400/40 text-[10px] text-amber-200">
                                缺少引用
                              </span>
                            )}
                          </div>

                          {/* Bottom Caption Bar */}
                          <div className="px-3 py-1.5 text-[10px] text-zinc-300 bg-[#121219] flex items-center justify-between gap-2">
                            <span className="truncate">{node.description || node.title}</span>
                            <span className="text-cyan-300/90 shrink-0 opacity-80 group-hover:opacity-100">
                              详情
                            </span>
                          </div>
                        </div>
                      );
                    })}

                    {/* Bottom Row: 4 Dark Markdown Spec Cards (`使用说明.md`, `制作计划.md`, `站位记忆.md`, `分镜列表.md` - 1:1 对应参考图) */}
                    {canvasMarkdownCards.map((docCard, idx) => {
                      const cardLeft = 40 + idx * 315;
                      const isDocSelected = activeDoc === docCard.key;
                      return (
                        <div
                          key={docCard.key}
                          onClick={() => selectDoc(docCard.key)}
                          style={{
                            position: 'absolute',
                            left: cardLeft,
                            top: docRowY,
                            width: 295,
                            height: 235,
                          }}
                          className={`cursor-pointer rounded-2xl border p-4 flex flex-col justify-between bg-[#14141d]/95 shadow-2xl shadow-black/70 transition-all ${
                            isDocSelected
                              ? 'border-indigo-400 ring-2 ring-indigo-400/30'
                              : 'border-white/[0.1] hover:border-white/25 hover:bg-[#181824]'
                          }`}
                        >
                          <div>
                            {/* Card File Header */}
                            <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-white/[0.08]">
                              <div className="flex items-center gap-1.5">
                                <FileText size={13} className="text-indigo-400" />
                                <span className="text-xs font-bold text-zinc-100 font-mono">
                                  {docCard.filename}
                                </span>
                              </div>
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-400/30">
                                {docCard.badge}
                              </span>
                            </div>

                            <h4 className="text-xs font-semibold text-white mb-2 truncate">
                              # {docCard.heading}
                            </h4>

                            <div className="space-y-1.5 text-[11px] text-zinc-400 leading-relaxed">
                              {docCard.lines.map((line, lineIdx) => (
                                <p key={lineIdx} className="line-clamp-2">
                                  {line}
                                </p>
                              ))}
                            </div>
                          </div>

                          <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-[10px] text-zinc-500">
                            <span>Markdown 实时规范文档</span>
                            <span className="text-indigo-300 font-medium">点击展开全文 &rarr;</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Top-Right Floating Minimap (`小地图` - 对应参考图右上角实时鸟瞰图) */}
              {showMinimap && (
                <div className="hidden md:block absolute top-4 right-4 z-20 w-52 rounded-2xl border border-white/15 bg-[#12121a]/90 backdrop-blur-xl p-2.5 shadow-2xl">
                  <div className="flex items-center justify-between text-[10px] text-zinc-400 mb-1.5 px-1">
                    <span className="font-semibold text-zinc-200 flex items-center gap-1">
                      <MapIcon size={11} className="text-cyan-400" /> 小地图
                    </span>
                    <span className="font-mono">{nodes.length + 4} 节点</span>
                  </div>
                  <div className="relative w-full h-28 rounded-xl bg-[#09090d] border border-white/[0.08] overflow-hidden">
                    {nodes.map((n) => {
                      const leftPct = Math.min(88, Math.max(2, (n.position.x / width) * 100));
                      const topPct = Math.min(62, Math.max(4, (n.position.y / height) * 100));
                      const colorCls =
                        n.kind === 'shot'
                          ? 'bg-purple-400/80'
                          : n.kind === 'character'
                            ? 'bg-emerald-400/80'
                            : n.kind === 'scene'
                              ? 'bg-cyan-400/80'
                              : 'bg-amber-400/80';
                      return (
                        <div
                          key={`mini-${n.key}`}
                          onClick={() => selectNode(n.key, true)}
                          style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                          className={`absolute w-6 h-3.5 rounded-[3px] cursor-pointer ${colorCls} ${
                            selected === n.key ? 'ring-1 ring-white' : 'opacity-80'
                          }`}
                          title={n.title}
                        />
                      );
                    })}
                    {/* Bottom 4 Markdown Cards in Minimap */}
                    {[0, 1, 2, 3].map((idx) => (
                      <div
                        key={`mini-doc-${idx}`}
                        style={{ left: `${6 + idx * 22}%`, bottom: '6px' }}
                        className="absolute w-8 h-4 rounded-[3px] bg-indigo-500/40 border border-indigo-400/50"
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Bottom-Center Floating Action Dock (对应参考图底部悬浮胶囊工具栏 `+  ↖  ✋  🎬  📁  ✨`) */}
              <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#161620]/95 border border-white/15 shadow-2xl shadow-black/80 backdrop-blur-xl">
                <button
                  type="button"
                  onClick={() => onOpen('assets')}
                  className="w-8 h-8 rounded-full bg-cyan-400 text-slate-950 hover:bg-cyan-300 flex items-center justify-center shadow-md transition-transform hover:scale-105"
                  title="新增角色、场景或分镜资产"
                >
                  <Plus size={16} strokeWidth={2.5} />
                </button>
                <span className="h-4 w-[1px] bg-white/10 mx-1" />
                <button
                  type="button"
                  onClick={() => setCanvasTool('select')}
                  className={`p-2 rounded-full transition-colors ${
                    canvasTool === 'select'
                      ? 'bg-white/15 text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                  title="指针选择模式"
                >
                  <MousePointer size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setCanvasTool('pan')}
                  className={`p-2 rounded-full transition-colors ${
                    canvasTool === 'pan'
                      ? 'bg-white/15 text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                  title="抓手平移模式"
                >
                  <Hand size={14} />
                </button>
                {onOpenDirectorSkills && (
                  <button
                    type="button"
                    onClick={onOpenDirectorSkills}
                    className="px-2.5 py-1 rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-200 text-xs flex items-center gap-1.5 transition-colors"
                    title="打开 20 位中外导演美学库"
                  >
                    <Sparkles size={13} className="text-amber-400" />
                    <span>导演库</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowInspectorDrawer((v) => !v)}
                  className={`px-2.5 py-1 rounded-full text-xs flex items-center gap-1.5 transition-colors ${
                    showInspectorDrawer
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                      : 'bg-white/[0.06] text-zinc-300 hover:text-white'
                  }`}
                  title="展开/收起当前选中素材详情与编辑器"
                >
                  <Folder size={13} />
                  <span>素材详情</span>
                </button>
                {onLoadDemoProject && (
                  <button
                    type="button"
                    onClick={onLoadDemoProject}
                    className="px-2.5 py-1 rounded-full bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-indigo-200 text-xs flex items-center gap-1.5 transition-colors"
                    title="一键重置并填充《青蛇·断桥夜雨》示范漫剧工程"
                  >
                    <Wand2 size={13} />
                    <span>示范大片</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* VIEW 2: `宫格` (Full-Stage Visual Storyboard Grid) */}
          {view === 'grid' && (
            <div className="flex-1 overflow-y-auto p-5 space-y-4 select-text bg-[#0b0b0e]">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      ['all', '全部素材'],
                      ['character', `角色 (${filteredCharacters.length})`],
                      ['scene', `场景 (${filteredScenes.length})`],
                      ['shot', `分镜 (${filteredShots.length})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setGridFilter(key)}
                      className={`px-3 py-1.5 rounded-xl text-xs transition-colors ${
                        gridFilter === key
                          ? 'bg-cyan-400 text-slate-950 font-bold'
                          : 'bg-[#171720] text-zinc-400 hover:text-zinc-200 border border-white/[0.08]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
                {(gridFilter === 'all' || gridFilter === 'character') &&
                  filteredCharacters.map((c) => {
                    const look = getCharacterPrimaryLook(c);
                    return (
                      <div
                        key={`grid-char-${c.id}`}
                        onClick={() => selectNode(`character:${c.id}`, true)}
                        className={`rounded-2xl border p-2.5 bg-[#15151e] cursor-pointer transition-all ${
                          selected === `character:${c.id}`
                            ? 'border-cyan-400 ring-1 ring-cyan-400'
                            : 'border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="aspect-video rounded-xl bg-[#0b0b0e] overflow-hidden relative">
                          {look.imageUrl ? (
                            <img
                              src={look.imageUrl}
                              alt={c.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs text-zinc-500">
                              角色 · {c.name}
                            </div>
                          )}
                          <span className="absolute top-2 left-2 text-[10px] bg-black/75 text-emerald-300 px-2 py-0.5 rounded-md border border-emerald-400/30">
                            角色
                          </span>
                        </div>
                        <div className="mt-2.5 text-xs font-semibold text-zinc-100 truncate">
                          {c.name}
                        </div>
                        <div className="text-[11px] text-zinc-400 truncate mt-0.5">{look.name}</div>
                      </div>
                    );
                  })}

                {(gridFilter === 'all' || gridFilter === 'scene') &&
                  filteredScenes.map((s) => (
                    <div
                      key={`grid-scene-${s.id}`}
                      onClick={() => selectNode(`scene:${s.id}`, true)}
                      className={`rounded-2xl border p-2.5 bg-[#15151e] cursor-pointer transition-all ${
                        selected === `scene:${s.id}`
                          ? 'border-cyan-400 ring-1 ring-cyan-400'
                          : 'border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="aspect-video rounded-xl bg-[#0b0b0e] overflow-hidden relative">
                        {s.referenceImage ? (
                          <img
                            src={s.referenceImage}
                            alt={s.location}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-zinc-500">
                            场景 · {s.location}
                          </div>
                        )}
                        <span className="absolute top-2 left-2 text-[10px] bg-black/75 text-cyan-300 px-2 py-0.5 rounded-md border border-cyan-400/30">
                          场景
                        </span>
                      </div>
                      <div className="mt-2.5 text-xs font-semibold text-zinc-100 truncate">
                        {s.location}
                      </div>
                      <div className="text-[11px] text-zinc-400 truncate mt-0.5">{s.time}</div>
                    </div>
                  ))}

                {(gridFilter === 'all' || gridFilter === 'shot') &&
                  filteredShots.map((sh) => {
                    const idx = project.shots.findIndex((x) => x.id === sh.id);
                    const thumb = sh.keyframes?.find((k) => k.type === 'start')?.imageUrl;
                    return (
                      <div
                        key={`grid-shot-${sh.id}`}
                        onClick={() => selectNode(`shot:${sh.id}`, true)}
                        className={`rounded-2xl border p-2.5 bg-[#15151e] cursor-pointer transition-all ${
                          selected === `shot:${sh.id}`
                            ? 'border-cyan-400 ring-1 ring-cyan-400'
                            : 'border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="aspect-video rounded-xl bg-[#0b0b0e] overflow-hidden relative">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={`镜头 ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs text-zinc-500 p-2 text-center">
                              镜头 {idx + 1}
                            </div>
                          )}
                          <span className="absolute top-2 left-2 text-[10px] bg-black/75 text-purple-300 px-2 py-0.5 rounded-md border border-purple-400/30">
                            sg_00{idx + 1}.mp4
                          </span>
                          <span className="absolute bottom-2 right-2 text-[10px] font-mono bg-black/80 text-zinc-100 px-1.5 py-0.5 rounded">
                            0:0{sh.interval?.duration || 6}
                          </span>
                        </div>
                        <div className="mt-2.5 text-xs font-semibold text-zinc-100 truncate">
                          镜头 {idx + 1} · {sh.cameraMovement || '固定'}
                        </div>
                        <div className="text-[11px] text-zinc-400 line-clamp-2 mt-0.5">
                          {sh.actionSummary}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* VIEW 3: `列表` (Structured Folder Tree + Split Inspector) */}
          {view === 'list' && (
            <div className="w-full xl:w-[410px] 2xl:w-[440px] shrink-0 flex flex-col border-r border-white/[0.08] bg-[#111116] min-h-0">
              <div className="h-10 shrink-0 px-3.5 border-b border-white/[0.07] flex items-center justify-between bg-[#14141c]">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-zinc-100">项目文件树</span>
                  <span className="text-[10px] text-zinc-500 font-mono">
                    {characters.length + scenes.length + project.shots.length}
                  </span>
                </div>
                <div className="flex items-center gap-1 text-zinc-400">
                  <button
                    type="button"
                    onClick={() => setSearchOpen((v) => !v)}
                    className="p-1.5 rounded-lg hover:bg-white/10 hover:text-zinc-100"
                    title="筛选分组与素材"
                  >
                    <Search size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const anyCollapsed = Object.values(collapsedGroups).some(Boolean);
                      if (anyCollapsed) {
                        setCollapsedGroups({});
                      } else {
                        const next: Record<string, boolean> = { skill: true };
                        characters.forEach((c) => (next[`char:${c.id}`] = true));
                        scenes.forEach((s) => (next[`scene:${s.id}`] = true));
                        project.shots.forEach((sh) => (next[`shot:${sh.id}`] = true));
                        setCollapsedGroups(next);
                      }
                    }}
                    className="p-1.5 rounded-lg hover:bg-white/10 hover:text-zinc-100"
                    title="全部展开 / 折叠"
                  >
                    <MoreHorizontal size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpen('assets')}
                    className="p-1.5 rounded-lg hover:bg-white/10 hover:text-zinc-100"
                    title="新增角色或场景资产"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>

              {searchOpen && (
                <div className="px-3 py-2 border-b border-white/[0.07] bg-[#14141c]">
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜索角色、场景、镜头..."
                    className="w-full rounded-lg bg-[#0b0b0e] border border-white/10 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-cyan-400/50"
                  />
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-3.5 space-y-5 select-text">
                {/* 1. Skill Folder */}
                <section className="space-y-2.5">
                  <div
                    onClick={() => toggleGroup('skill')}
                    className="flex items-center gap-2 cursor-pointer group"
                  >
                    {collapsedGroups['skill'] ? (
                      <ChevronRight size={14} className="text-zinc-500" />
                    ) : (
                      <ChevronDown size={14} className="text-zinc-500" />
                    )}
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-semibold">
                      Skill
                    </span>
                    <span className="text-xs font-semibold text-zinc-100 group-hover:text-white">
                      {activeDirector.directorName} · {activeDirector.name}
                    </span>
                  </div>

                  {!collapsedGroups['skill'] && (
                    <div className="pl-4 grid grid-cols-4 gap-2">
                      {(
                        [
                          ['doc:script', '制作计划.md'],
                          ['doc:media', '使用说明.md'],
                          ['doc:prompts', '站位记忆.md'],
                          ['doc:edl', '分镜列表.md'],
                        ] as const
                      ).map(([docKey, docTitle]) => (
                        <button
                          key={docKey}
                          type="button"
                          onClick={() => selectDoc(docKey)}
                          className={`h-16 rounded-xl border p-2 text-left flex flex-col justify-between transition-all ${
                            activeDoc === docKey
                              ? 'border-indigo-400 bg-[#20202e] shadow-md'
                              : 'border-white/[0.08] bg-[#181822] hover:border-white/20'
                          }`}
                        >
                          <span className="text-[10px] text-zinc-200 font-medium line-clamp-1">
                            {docTitle}
                          </span>
                          <FileText size={15} className="text-indigo-400/80" />
                        </button>
                      ))}
                    </div>
                  )}
                </section>

                {/* 2. Characters */}
                {filteredCharacters.map((char) => {
                  const groupKey = `char:${char.id}`;
                  const isCollapsed = !!collapsedGroups[groupKey];
                  const primaryLook = getCharacterPrimaryLook(char);
                  const allLooks = [
                    {
                      id: undefined as string | undefined,
                      name: '基础定妆',
                      url: char.referenceImage,
                    },
                    ...(char.variations || []).map((v) => ({
                      id: v.id,
                      name: v.name,
                      url: v.referenceImage,
                    })),
                  ];
                  const isExpandedText = !!expandedText[groupKey];

                  return (
                    <section key={char.id} className="space-y-2 rounded-xl p-2 bg-[#15151e]/60">
                      <div className="flex items-center justify-between gap-2">
                        <div
                          onClick={() => toggleGroup(groupKey)}
                          className="flex items-center gap-1.5 cursor-pointer min-w-0"
                        >
                          {isCollapsed ? (
                            <ChevronRight size={14} className="text-zinc-500 shrink-0" />
                          ) : (
                            <ChevronDown size={14} className="text-zinc-500 shrink-0" />
                          )}
                          <Folder size={14} className="text-emerald-300 shrink-0" />
                          <span className="text-xs font-semibold text-zinc-100 truncate">
                            {char.name}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => selectNode(`character:${char.id}`, true)}
                          className="text-[10px] text-cyan-300 hover:underline shrink-0"
                        >
                          定妆详情
                        </button>
                      </div>

                      {!isCollapsed && (
                        <div className="pl-4 space-y-2">
                          <div
                            onClick={() => selectNode(`character:${char.id}`, true)}
                            className="text-xs text-zinc-400 leading-5 cursor-pointer"
                          >
                            <p className={isExpandedText ? '' : 'line-clamp-2'}>
                              {char.personality} · {char.visualPrompt}
                            </p>
                          </div>
                          <div className="grid grid-cols-4 gap-1.5">
                            {allLooks.map((look, idx) => {
                              const isPrimary =
                                (look.id === undefined && !char.primaryVariationId) ||
                                (look.id !== undefined && char.primaryVariationId === look.id);
                              return (
                                <div
                                  key={look.id || `base-${idx}`}
                                  onClick={() => selectNode(`character:${char.id}`, true)}
                                  className={`relative aspect-square rounded-lg overflow-hidden bg-[#0b0b0e] border cursor-pointer group ${
                                    isPrimary ? 'border-rose-400' : 'border-white/10'
                                  }`}
                                >
                                  {look.url ? (
                                    <img
                                      src={look.url}
                                      alt={look.name}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center text-[10px] text-zinc-500 p-1 text-center">
                                      {look.name}
                                    </div>
                                  )}
                                  <button
                                    type="button"
                                    onClick={(e) => handleSetPrimaryVariation(char.id, look.id, e)}
                                    className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-black/75 text-rose-400 flex items-center justify-center"
                                  >
                                    <Heart size={9} fill={isPrimary ? 'currentColor' : 'none'} />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </section>
                  );
                })}

                {/* 3. Scenes */}
                {filteredScenes.map((sc) => {
                  const groupKey = `scene:${sc.id}`;
                  const isCollapsed = !!collapsedGroups[groupKey];
                  return (
                    <section key={sc.id} className="space-y-2 rounded-xl p-2 bg-[#15151e]/60">
                      <div className="flex items-center justify-between gap-2">
                        <div
                          onClick={() => toggleGroup(groupKey)}
                          className="flex items-center gap-1.5 cursor-pointer min-w-0"
                        >
                          {isCollapsed ? (
                            <ChevronRight size={14} className="text-zinc-500 shrink-0" />
                          ) : (
                            <ChevronDown size={14} className="text-zinc-500 shrink-0" />
                          )}
                          <Folder size={14} className="text-cyan-300 shrink-0" />
                          <span className="text-xs font-semibold text-zinc-100 truncate">
                            场景 · {sc.location}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => selectNode(`scene:${sc.id}`, true)}
                          className="text-[10px] text-cyan-300 hover:underline shrink-0"
                        >
                          空间详情
                        </button>
                      </div>
                      {!isCollapsed && (
                        <div
                          onClick={() => selectNode(`scene:${sc.id}`, true)}
                          className="pl-4 flex items-center gap-2.5 cursor-pointer"
                        >
                          <div className="w-20 h-12 rounded-lg bg-[#0b0b0e] border border-white/10 overflow-hidden shrink-0">
                            {sc.referenceImage ? (
                              <img
                                src={sc.referenceImage}
                                alt={sc.location}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[10px] text-zinc-500">
                                {sc.location}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] text-zinc-300 truncate">{sc.time}</div>
                            <p className="text-[10px] text-zinc-400 line-clamp-2 mt-0.5">
                              {sc.atmosphere || sc.visualPrompt}
                            </p>
                          </div>
                        </div>
                      )}
                    </section>
                  );
                })}

                {/* 4. Shots */}
                {filteredShots.map((shot) => {
                  const idx = project.shots.findIndex((s) => s.id === shot.id);
                  const startImg = shot.keyframes?.find((k) => k.type === 'start')?.imageUrl;
                  return (
                    <div
                      key={shot.id}
                      onClick={() => selectNode(`shot:${shot.id}`, true)}
                      className="rounded-xl border border-white/10 bg-[#15151e] p-2.5 flex items-center gap-3 cursor-pointer hover:border-cyan-400/50"
                    >
                      <div className="w-20 h-12 rounded-lg bg-[#0b0b0e] overflow-hidden shrink-0">
                        {startImg && (
                          <img src={startImg} alt="" className="w-full h-full object-cover" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-zinc-100 truncate">
                          镜头 {idx + 1} · {shot.cameraMovement || '固定'}
                        </div>
                        <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                          {shot.actionSummary}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Inspector Stage: Always visible in `list` mode, or slide-over drawer in `canvas` / `grid` mode when opened */}
          {(view === 'list' || showInspectorDrawer) && (
            <div
              className={
                view === 'list'
                  ? 'flex-1 min-w-0 flex flex-col bg-[#0e0e13]'
                  : 'absolute inset-y-0 right-0 z-30 w-full max-w-[460px] border-l border-white/15 bg-[#111118]/98 backdrop-blur-2xl shadow-2xl flex flex-col'
              }
            >
              {view !== 'list' && (
                <div className="h-10 px-4 border-b border-white/[0.08] bg-[#161620] flex items-center justify-between shrink-0">
                  <span className="text-xs font-semibold text-cyan-300 flex items-center gap-1.5">
                    <Film size={13} /> 素材与规范详情检查器
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowInspectorDrawer(false)}
                    className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 text-xs flex items-center gap-1"
                  >
                    <PanelRightClose size={13} />
                    收起
                  </button>
                </div>
              )}
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <WorkspaceInspector
                  key={`${project.id}:${openNode?.key || activeDoc || 'stage'}`}
                  project={project}
                  scope={scope}
                  activeDoc={activeDoc}
                  showTimeline={showTimeline}
                  onToggleTimeline={() => setShowTimeline((v) => !v)}
                  onClearSelection={() => {
                    setSelected(null);
                    setActiveDoc(null);
                    setShowInspectorDrawer(false);
                  }}
                  onSelectScope={selectScope}
                  compact={false}
                  updateProject={updateProject}
                  onOpen={() => onOpen(openNode ? destination(openNode) : 'script', openNode)}
                />
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: `对话` (MiniMax Design / Flova Intelligent Director Agent Column) */}
        {showAssistantColumn && (
          <div
            className={`${
              panel === 'assistant' ? 'flex' : 'hidden'
            } lg:flex w-full lg:w-[370px] xl:w-[395px] shrink-0 min-h-0 border-l border-white/[0.08] bg-[#111116]`}
          >
            <CanvasAgent
              key={project.id}
              project={project}
              scope={scope}
              onSelectScope={selectScope}
              onClose={() => setShowAssistantColumn(false)}
              onOpenDirectorSkills={onOpenDirectorSkills}
              onOpenModelConfig={onOpenModelConfig}
              onLoadDemoProject={onLoadDemoProject}
              updateProject={updateProject}
            />
          </div>
        )}
      </div>
    </div>
  );
}
