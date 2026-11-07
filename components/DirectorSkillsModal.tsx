// Author: forsearch | Updated: 2026-11-01
// 导演美学 Skills 库可视化模态框组件 (DirectorSkillsModal.tsx) - 统一深色影视工作台视觉 (#0b0b0e / #121218)
import React, { useState } from 'react';
import {
  BUILTIN_DIRECTOR_SKILLS,
  getDirectorSkillById,
  evaluateDialogueDurationConflict,
} from '../services/directorSkills';
import { ProjectState } from '../types';
import {
  Sparkles,
  Film,
  X,
  Check,
  Clock,
  Compass,
  Palette,
  UserCheck,
  AlertTriangle,
  Layers,
  ChevronRight,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  project: ProjectState;
  onSelectSkill: (skillId: string) => void;
}

export const DirectorSkillsModal: React.FC<Props> = ({
  isOpen,
  onClose,
  project,
  onSelectSkill,
}) => {
  const [activeTab, setActiveTab] = useState<'all' | 'domestic' | 'international'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('全部');
  const [previewSkillId, setPreviewSkillId] = useState<string>(
    project.directorSkillId || BUILTIN_DIRECTOR_SKILLS[0].id
  );
  const [activePlaybookTab, setActivePlaybookTab] = useState<
    'aesthetics' | 'media' | 'prompt' | 'delivery'
  >('aesthetics');

  if (!isOpen) return null;

  const currentActiveSkillId = project.directorSkillId;
  const previewSkill = getDirectorSkillById(previewSkillId);

  const filteredSkills = BUILTIN_DIRECTOR_SKILLS.filter((skill) => {
    if (activeTab === 'domestic' && skill.region !== 'domestic') return false;
    if (activeTab === 'international' && skill.region !== 'international') return false;
    if (selectedCategory !== '全部' && skill.category !== selectedCategory) return false;
    return true;
  });

  const categories = ['全部', '大师美学', '武侠古风', '悬疑科幻', '动漫游戏', '都市情感'];
  const durationConflict = evaluateDialogueDurationConflict(project, previewSkill.id);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl animate-in fade-in duration-200 select-none">
      <div className="relative w-full max-w-6xl h-[88vh] bg-[#111116] border border-white/10 rounded-3xl shadow-2xl shadow-black/80 flex flex-col overflow-hidden text-zinc-100">
        {/* 顶部 Header */}
        <div className="px-7 py-4 border-b border-white/[0.08] flex items-center justify-between shrink-0 bg-[#15151c]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-rose-500/20 via-amber-500/20 to-cyan-400/20 border border-white/15 flex items-center justify-center shadow-lg">
              <Film className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-bold text-white tracking-tight">
                  全球电影大师美学 Skills 库
                </h2>
                <span className="text-[11px] bg-amber-500/15 text-amber-300 border border-amber-400/30 px-2.5 py-0.5 rounded-full font-mono">
                  20 位殿堂级导演风格引擎
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                一键挂载大师级构图法则、光影签名、角色同框防撞脸与剪辑时长预检，自动注入分镜与视频生成提示词
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-zinc-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
            title="关闭"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 过滤筛选条 */}
        <div className="px-7 py-3 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-4 bg-[#0e0e13] text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex p-1 bg-[#181820] rounded-xl border border-white/[0.08]">
              <button
                onClick={() => setActiveTab('all')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  activeTab === 'all'
                    ? 'bg-cyan-400 text-slate-950 font-bold shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                全部导演 ({BUILTIN_DIRECTOR_SKILLS.length})
              </button>
              <button
                onClick={() => setActiveTab('domestic')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  activeTab === 'domestic'
                    ? 'bg-cyan-400 text-slate-950 font-bold shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                国内名导 (10)
              </button>
              <button
                onClick={() => setActiveTab('international')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  activeTab === 'international'
                    ? 'bg-cyan-400 text-slate-950 font-bold shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                国际大师 (10)
              </button>
            </div>

            <div className="h-4 w-[1px] bg-white/10 mx-1" />

            <div className="flex items-center gap-1.5 overflow-x-auto">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1 rounded-lg border text-xs transition-all ${
                    selectedCategory === cat
                      ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200 font-medium'
                      : 'border-white/[0.06] bg-[#16161e] text-zinc-400 hover:text-zinc-200 hover:border-white/15'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {currentActiveSkillId && (
            <div className="text-xs text-zinc-400 flex items-center gap-2">
              <span>当前项目已挂载：</span>
              <span className="font-semibold text-emerald-300 bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-1 rounded-lg">
                {getDirectorSkillById(currentActiveSkillId).name}
              </span>
            </div>
          )}
        </div>

        {/* 主体两栏布局 */}
        <div className="flex-1 flex overflow-hidden">
          {/* 左侧列表 */}
          <div className="w-5/12 border-r border-white/[0.08] overflow-y-auto p-5 space-y-2.5 bg-[#0d0d12]">
            {filteredSkills.map((skill) => {
              const isSelected = skill.id === previewSkillId;
              const isMounted = skill.id === currentActiveSkillId;

              return (
                <div
                  key={skill.id}
                  onClick={() => setPreviewSkillId(skill.id)}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer relative group ${
                    isSelected
                      ? 'bg-[#1a1a24] border-cyan-400/60 ring-1 ring-cyan-400/30 shadow-lg'
                      : 'bg-[#14141c] border-white/[0.07] hover:border-white/20 hover:bg-[#181822]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-sm text-white group-hover:text-cyan-200 transition-colors">
                          {skill.name}
                        </h3>
                        {isMounted && (
                          <span className="flex items-center gap-1 text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-2 py-0.5 rounded-full font-mono">
                            <Check className="w-3 h-3" /> 已挂载
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1.5 text-xs text-zinc-400">
                        <span className="text-cyan-300 font-medium">{skill.directorName}</span>
                        <span>•</span>
                        <span className="text-[11px] bg-white/[0.06] px-2 py-0.5 rounded text-zinc-300">
                          {skill.category}
                        </span>
                        <span>•</span>
                        <span className="text-[11px] font-mono text-zinc-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> 单镜约 {skill.avgShotSeconds}s
                        </span>
                      </div>
                    </div>

                    <ChevronRight
                      className={`w-4 h-4 transition-transform shrink-0 mt-1 ${
                        isSelected
                          ? 'text-cyan-300 translate-x-0.5'
                          : 'text-zinc-600 group-hover:text-zinc-400'
                      }`}
                    />
                  </div>

                  <p className="text-xs text-zinc-400 line-clamp-2 mt-2 leading-relaxed">
                    {skill.summary}
                  </p>

                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {skill.representativeWorks.map((work) => (
                      <span
                        key={work}
                        className="text-[10px] text-zinc-300 bg-[#0b0b0e] border border-white/[0.06] px-2 py-0.5 rounded-md"
                      >
                        {work}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* 右侧详情面板 */}
          <div className="flex-1 flex flex-col overflow-hidden bg-[#111116] select-text">
            <div className="p-6 border-b border-white/[0.08] shrink-0 bg-[#15151d]">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono px-2.5 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 border border-cyan-400/30">
                      {previewSkill.region === 'domestic' ? '国内殿堂名导' : '国际电影大师'}
                    </span>
                    <span className="text-xs text-zinc-400">• {previewSkill.category}</span>
                  </div>
                  <h3 className="text-xl font-bold text-white mt-1.5">{previewSkill.name}</h3>
                  <p className="text-xs text-zinc-400 mt-1">
                    导演代表作：{previewSkill.representativeWorks.join(' ')}
                  </p>
                </div>

                <button
                  onClick={() => onSelectSkill(previewSkill.id)}
                  className={`px-5 py-2.5 rounded-xl text-xs font-bold tracking-wide flex items-center gap-2 transition-all shadow-lg shrink-0 ${
                    previewSkill.id === currentActiveSkillId
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 cursor-default'
                      : 'bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 hover:from-cyan-300 hover:to-sky-300 shadow-cyan-500/20'
                  }`}
                >
                  {previewSkill.id === currentActiveSkillId ? (
                    <>
                      <Check className="w-4 h-4" /> 当前项目已应用该 Skill
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" /> 一键挂载到当前项目
                    </>
                  )}
                </button>
              </div>

              {/* 对白-时长预检器提示 */}
              <div
                className={`mt-4 p-3.5 rounded-xl border flex items-start gap-3 text-xs leading-relaxed ${
                  durationConflict.hasConflict
                    ? 'bg-amber-950/40 border-amber-500/40 text-amber-200'
                    : 'bg-[#1a1a24] border-cyan-400/25 text-cyan-200'
                }`}
              >
                {durationConflict.hasConflict ? (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <Clock className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <span className="font-semibold">
                    {durationConflict.hasConflict ? '对白—时长矛盾预警：' : '节奏评估：'}
                  </span>
                  {durationConflict.suggestionMessage}
                </div>
              </div>
            </div>

            {/* 四件套 Playbook 导航 */}
            <div className="px-6 border-b border-white/[0.08] flex items-center gap-5 bg-[#0e0e13] text-xs shrink-0">
              <button
                onClick={() => setActivePlaybookTab('aesthetics')}
                className={`py-3 flex items-center gap-2 border-b-2 font-medium transition-colors ${
                  activePlaybookTab === 'aesthetics'
                    ? 'border-cyan-400 text-cyan-300'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Compass className="w-3.5 h-3.5" /> 1. 美学与机位规范 (skill.md)
              </button>
              <button
                onClick={() => setActivePlaybookTab('media')}
                className={`py-3 flex items-center gap-2 border-b-2 font-medium transition-colors ${
                  activePlaybookTab === 'media'
                    ? 'border-cyan-400 text-cyan-300'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" /> 2. 角色定妆规范 (媒体生成.md)
              </button>
              <button
                onClick={() => setActivePlaybookTab('prompt')}
                className={`py-3 flex items-center gap-2 border-b-2 font-medium transition-colors ${
                  activePlaybookTab === 'prompt'
                    ? 'border-cyan-400 text-cyan-300'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Palette className="w-3.5 h-3.5" /> 3. 分镜提示词公式 (提示词写作.md)
              </button>
              <button
                onClick={() => setActivePlaybookTab('delivery')}
                className={`py-3 flex items-center gap-2 border-b-2 font-medium transition-colors ${
                  activePlaybookTab === 'delivery'
                    ? 'border-cyan-400 text-cyan-300'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5" /> 4. 剪辑交付规范 (剪辑交付.md)
              </button>
            </div>

            {/* 四件套内容展示区 */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs leading-relaxed">
              {activePlaybookTab === 'aesthetics' && (
                <div className="space-y-4">
                  <div className="bg-[#181822] border border-white/10 rounded-2xl p-4">
                    <h4 className="text-cyan-300 font-semibold mb-1.5 flex items-center gap-2">
                      <Palette className="w-4 h-4" /> 色彩与光影签名 (Color & Lighting)
                    </h4>
                    <p className="text-zinc-200">{previewSkill.colorAndLightingSignature}</p>
                  </div>

                  <div className="bg-[#181822] border border-white/10 rounded-2xl p-4">
                    <h4 className="text-cyan-300 font-semibold mb-1.5 flex items-center gap-2">
                      <Compass className="w-4 h-4" /> 镜头调度与构图法则 (Camera & Blocking)
                    </h4>
                    <p className="text-zinc-200">{previewSkill.cameraAndBlockingRules}</p>
                  </div>

                  <div className="bg-amber-950/30 border border-amber-500/30 rounded-2xl p-4">
                    <h4 className="text-amber-300 font-semibold mb-1.5 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-400" /> 美学禁忌约束 (Negative Constraints)
                    </h4>
                    <p className="text-amber-100">{previewSkill.negativeConstraints}</p>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#0b0b0e] border border-white/[0.08] text-zinc-300 font-mono whitespace-pre-wrap">
                    {previewSkill.playbooks.aestheticsMd}
                  </div>
                </div>
              )}

              {activePlaybookTab === 'media' && (
                <div className="space-y-4">
                  <div className="bg-[#181822] border border-white/10 rounded-2xl p-4">
                    <h4 className="text-cyan-300 font-semibold mb-1.5 flex items-center gap-2">
                      <UserCheck className="w-4 h-4" /> 角色定妆与同框防撞脸 (Character Casting)
                    </h4>
                    <p className="text-zinc-200">{previewSkill.characterCastingRules}</p>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#0b0b0e] border border-white/[0.08] text-zinc-300 font-mono whitespace-pre-wrap">
                    {previewSkill.playbooks.mediaGenMd}
                  </div>
                </div>
              )}

              {activePlaybookTab === 'prompt' && (
                <div className="space-y-4">
                  <div className="bg-[#181822] border border-white/10 rounded-2xl p-4">
                    <h4 className="text-cyan-300 font-semibold mb-2 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-cyan-300" /> 编译到生成提示词的上下文预览
                    </h4>
                    <pre className="p-3.5 bg-[#0b0b0e] border border-cyan-400/25 rounded-xl text-cyan-200 font-mono text-[11px] whitespace-pre-wrap">
                      {previewSkill.playbooks.promptGuideMd}
                    </pre>
                  </div>
                </div>
              )}

              {activePlaybookTab === 'delivery' && (
                <div className="space-y-4">
                  <div className="bg-[#181822] border border-white/10 rounded-2xl p-4">
                    <h4 className="text-cyan-300 font-semibold mb-1.5 flex items-center gap-2">
                      <Clock className="w-4 h-4" /> 推荐单镜头时长与剪辑节奏
                    </h4>
                    <p className="text-zinc-200">
                      基准单镜时长：<strong className="text-white">{previewSkill.avgShotSeconds} 秒</strong>。默认画幅比：
                      <strong className="text-white">{previewSkill.defaultAspectRatio}</strong>。
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#0b0b0e] border border-white/[0.08] text-zinc-300 font-mono whitespace-pre-wrap">
                    {previewSkill.playbooks.editingDeliveryMd}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
