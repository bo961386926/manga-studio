// Author: forsearch | Redesigned for MiniMax Design / Flova Studio with Dual Theme (白色 / 柔和暗色)
import React, { useState } from 'react';
import {
  Sparkles,
  FolderGit2,
  Cpu,
  LayoutGrid,
  Plus,
  Film,
  ChevronDown,
  ChevronRight,
  Wand2,
  Clapperboard,
  Sun,
  Moon,
} from 'lucide-react';
import type { ProjectState } from '../types';
import { getDirectorSkillById } from '../services/directorSkills';
import { useStudioTheme } from '../services/theme';

interface SidebarProps {
  onShowDirectorSkills?: () => void;
  currentStage: string;
  setStage: (stage: 'script' | 'assets' | 'director' | 'export' | 'prompts' | 'canvas') => void;
  onExit: () => void;
  projectName?: string;
  projectId?: string;
  directorSkillId?: string;
  projectList?: ProjectState[];
  onSelectProject?: (proj: ProjectState) => void;
  onCreateNewProject?: () => void;
  onLoadDemoProject?: () => void;
  onShowOnboarding?: () => void;
  onShowModelConfig?: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({
  currentStage,
  setStage,
  onExit,
  projectName,
  projectId,
  directorSkillId,
  projectList = [],
  onSelectProject,
  onCreateNewProject,
  onLoadDemoProject,
  onShowModelConfig,
  onShowDirectorSkills,
}) => {
  const [showAdvancedStages, setShowAdvancedStages] = useState(false);
  const [theme, setTheme] = useStudioTheme();
  const activeDirector = directorSkillId ? getDirectorSkillById(directorSkillId) : null;

  return (
    <aside className="w-56 bg-[#0d0d12] border-r border-white/[0.08] h-screen fixed left-0 top-0 flex flex-col z-50 select-none text-zinc-300">
      {/* 顶部品牌区 */}
      <div className="h-13 px-4 border-b border-white/[0.07] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-rose-500 via-amber-500 to-cyan-400 p-[1px] shrink-0 shadow-md shadow-rose-500/10">
            <div className="w-full h-full bg-[#0d0d12] rounded-[7px] flex items-center justify-center">
              <img src="/logo.svg" alt="Logo" className="w-4 h-4" />
            </div>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-white tracking-tight truncate">
                漫剧工场
              </span>
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/[0.08] text-zinc-300 font-mono">
                PRO
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 主操作区：开始创作 + 核心入口 */}
      <div className="p-3 space-y-1.5">
        <button
          type="button"
          onClick={() => {
            if (onCreateNewProject) onCreateNewProject();
            else setStage('canvas');
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 hover:from-cyan-300 hover:to-sky-300 shadow-lg shadow-cyan-500/15 transition-all"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>开始创作</span>
        </button>

        <div className="pt-1 space-y-1">
          <button
            type="button"
            onClick={() => setStage('canvas')}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
              currentStage === 'canvas'
                ? 'bg-[#1c1c26] text-white border border-white/15 shadow-sm'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] border border-transparent'
            }`}
          >
            <LayoutGrid className="w-4 h-4 text-cyan-400 shrink-0" />
            <span className="truncate">创作工作台</span>
          </button>

          <button
            type="button"
            onClick={onExit}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] border border-transparent transition-all"
          >
            <FolderGit2 className="w-4 h-4 text-purple-400 shrink-0" />
            <span className="truncate">项目库</span>
          </button>

          {onShowDirectorSkills && (
            <button
              type="button"
              onClick={onShowDirectorSkills}
              className="w-full flex flex-col gap-1 px-3 py-2 rounded-xl text-xs font-medium text-zinc-300 hover:text-white bg-[#14141c] hover:bg-[#1b1b26] border border-white/[0.07] transition-all group"
            >
              <div className="w-full flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-amber-400 group-hover:scale-110 transition-transform shrink-0" />
                  <span>技能 · 导演库</span>
                </div>
                <span className="text-[10px] font-mono bg-amber-500/15 text-amber-300 border border-amber-400/30 px-1.5 py-0.5 rounded">
                  20
                </span>
              </div>
              {activeDirector && (
                <div className="flex items-center gap-1.5 pl-6 text-[10px] text-emerald-300 truncate">
                  <Film className="w-3 h-3 shrink-0" />
                  <span className="truncate">当前：{activeDirector.directorName}美学</span>
                </div>
              )}
            </button>
          )}
        </div>
      </div>

      {/* 项目列表区 */}
      <div className="px-4 pt-2 pb-1 flex items-center justify-between">
        <span className="text-[11px] font-semibold text-zinc-500 tracking-wider">项目</span>
        {onLoadDemoProject && (
          <button
            type="button"
            onClick={onLoadDemoProject}
            className="text-[10px] text-cyan-300 hover:text-cyan-200 flex items-center gap-1"
            title="一键载入《青蛇·断桥夜雨》完整示范漫剧工程"
          >
            <Wand2 className="w-3 h-3" />
            示范工程
          </button>
        )}
      </div>

      <div className="px-2.5 space-y-1 flex-1 overflow-y-auto">
        {projectList.length > 0 ? (
          projectList.slice(0, 12).map((item) => {
            const isCurrent = item.id === projectId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (isCurrent) {
                    setStage('canvas');
                  } else if (onSelectProject) {
                    onSelectProject(item);
                  }
                }}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center gap-2 transition-all ${
                  isCurrent
                    ? 'bg-[#1c1c26] text-white font-semibold border border-white/10 shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isCurrent ? 'bg-cyan-400' : 'bg-zinc-600'
                  }`}
                />
                <span className="truncate flex-1">{item.title || '未命名漫剧'}</span>
              </button>
            );
          })
        ) : (
          <div className="px-3 py-2 rounded-xl bg-[#14141c] border border-white/[0.06] text-xs text-zinc-200 flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />
            <span className="truncate">{projectName || '青蛇·断桥夜雨'}</span>
          </div>
        )}

        {/* 可折叠的专项精修入口 */}
        <div className="pt-3 mt-2 border-t border-white/[0.06]">
          <button
            type="button"
            onClick={() => setShowAdvancedStages((v) => !v)}
            className="w-full px-2.5 py-1.5 text-[11px] text-zinc-500 hover:text-zinc-300 flex items-center justify-between"
          >
            <span className="flex items-center gap-1.5">
              <Clapperboard className="w-3.5 h-3.5" />
              专项精修与导出
            </span>
            {showAdvancedStages ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>

          {showAdvancedStages && (
            <div className="mt-1 space-y-0.5 pl-2">
              {[
                { id: 'script', label: '剧本与分镜拆解' },
                { id: 'assets', label: '角色与场景定妆' },
                { id: 'director', label: '单镜关键帧工作台' },
                { id: 'prompts', label: '提示词与资产字典' },
                { id: 'export', label: '成片混音与导出' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStage(item.id as any)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                    currentStage === item.id
                      ? 'text-cyan-300 bg-cyan-500/10 font-medium'
                      : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.03]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 底部：双色主题切换 (☀️ 清爽白色 / 🌙 柔和暗色) + 模型网关 + 账号状态栏 */}
      <div className="p-3 border-t border-white/[0.07] space-y-2 bg-[#0a0a0e] text-xs">
        {/* 双主题分段切换器 */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#14141c] border border-white/[0.07]">
          <button
            type="button"
            onClick={() => setTheme('light')}
            aria-pressed={theme === 'light'}
            className={`py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1.5 transition-all ${
              theme === 'light'
                ? 'bg-[#282838] text-white font-semibold shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Sun className="w-3.5 h-3.5 text-amber-400" />
            <span>清爽白色</span>
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            aria-pressed={theme === 'dark'}
            className={`py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1.5 transition-all ${
              theme === 'dark'
                ? 'bg-[#282838] text-white font-semibold shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Moon className="w-3.5 h-3.5 text-cyan-400" />
            <span>柔和暗色</span>
          </button>
        </div>

        {onShowModelConfig && (
          <button
            type="button"
            onClick={onShowModelConfig}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-[#14141c] hover:bg-[#1c1c26] border border-white/[0.07] text-zinc-300 hover:text-white transition-colors"
          >
            <span className="flex items-center gap-2">
              <Cpu className="w-3.5 h-3.5 text-cyan-400" /> 模型网关配置
            </span>
            <span className="text-[10px] text-zinc-500 font-mono">API</span>
          </button>
        )}

        <div className="flex items-center justify-between px-2 py-1 text-[11px] text-zinc-400">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-cyan-500 to-indigo-500 text-white font-bold text-[10px] flex items-center justify-center shrink-0">
              M
            </div>
            <span className="truncate text-zinc-300 font-medium">Studio 创作者</span>
          </div>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            已就绪
          </span>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
