// Author: forsearch | Updated: 2026-11-01
import React, { useState, useEffect, useRef } from 'react';
import Sidebar from './components/Sidebar';
import StageScript from './components/StageScript';
import StageAssets from './components/StageAssets';
import StageDirector from './components/StageDirector';
import ProjectCanvas from './components/ProjectCanvas';
import StageExport from './components/StageExport';
import StagePrompts from './components/StagePrompts';
import Dashboard from './components/Dashboard';
import Onboarding, { shouldShowOnboarding, resetOnboarding } from './components/Onboarding';
import ModelConfigModal from './components/ModelConfig';
import { DirectorSkillsModal } from './components/DirectorSkillsModal';
import ErrorBoundary from './components/ErrorBoundary';
import { ProjectState } from './types';
import { Save, CheckCircle, ArrowLeft, Sparkles } from 'lucide-react';
import {
  saveProjectToDB,
  loadProjectFromDB,
  getAllProjectsMetadata,
  createNewProjectState,
} from './services/storageService';
import { buildDemoShowcaseProject } from './services/demoProject';
import { getDirectorSkillById } from './services/directorSkills';
import { getStudioTheme, setStudioTheme } from './services/theme';
import { commitProjectUpdate, updateForProject } from './services/projectUpdateScope';
import { createProjectSaveQueue, saveIfCurrent } from './services/projectSaveQueue';
import {
  hasActiveProjectWork,
  loadFullProject,
  loadStartupProject,
  prepareProjectExit,
} from './services/projectNavigation';
import { refreshCsrf } from './services/authClient';
import { setLogCallback, clearLogCallback } from './services/renderLogService';
import { initRegistry } from './services/modelRegistry';
import { findVideoJobByKey, getJob } from './services/modelGatewayClient';
import { applyRecoveredVideoState } from './services/videoRecovery';
import {
  findUncertainGenerationTasks,
  resolveUncertainGenerationTasks,
} from './services/generationRecovery';

function App() {
  const [project, setProject] = useState<ProjectState | null>(null);
  const [projectList, setProjectList] = useState<ProjectState[]>([]);
  const [canvasShotTarget, setCanvasShotTarget] = useState<string | null>(null);
  const [canvasAssetTarget, setCanvasAssetTarget] = useState<{
    kind: 'character' | 'scene';
    id: string;
  } | null>(null);
  const projectRef = useRef<ProjectState | null>(null);
  const commitProject = (update: (prev: ProjectState | null) => ProjectState | null) =>
    commitProjectUpdate(projectRef, setProject, update);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved'>('saved');
  const [showSaveStatus, setShowSaveStatus] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showModelConfig, setShowModelConfig] = useState(false);
  const [startupError, setStartupError] = useState(false);
  const [showDirectorSkills, setShowDirectorSkills] = useState(
    () => typeof window !== 'undefined' && window.location.search.includes('open_skills=1')
  );

  const saveTimeoutRef = useRef<any>(null);
  const saveQueueRef = useRef(createProjectSaveQueue(saveProjectToDB));
  const saveRevisionRef = useRef(0);
  const hideStatusTimeoutRef = useRef<any>(null);

  const refreshProjectList = async () => {
    try {
      const list = await getAllProjectsMetadata();
      if (Array.isArray(list)) {
        setProjectList(list);
      }
      return list || [];
    } catch {
      return [];
    }
  };

  useEffect(() => {
    const checkMobile = () => {
      const isMobileDevice =
        /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
          navigator.userAgent
        ) || window.innerWidth < 1024;
      setIsMobile(isMobileDevice);
    };

    checkMobile();
    window.addEventListener('resize', checkMobile);

    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    initRegistry();
    setStudioTheme(getStudioTheme());

    // 启动时保留并打开最近项目；只有没有项目时才创建示范工程。
    const autoEnterLatest = async () => {
      try {
        const list = await getAllProjectsMetadata();
        setProjectList(list);
        const project = await loadStartupProject(list, loadProjectFromDB, saveProjectToDB, buildDemoShowcaseProject);
        commitProject(() => project);
        if (!list?.length) void refreshProjectList();
      } catch (err) {
        console.warn('[App] 无法加载项目:', err);
        setStartupError(true);
      }
    };
    void autoEnterLatest();
  }, []);

  const handleOnboardingComplete = () => {
    setShowOnboarding(false);
  };

  const handleOnboardingQuickStart = () => {
    setShowOnboarding(false);
  };

  const handleShowOnboarding = () => {
    resetOnboarding();
    setShowOnboarding(true);
  };

  const handleShowModelConfig = () => {
    setShowModelConfig(true);
  };

  useEffect(() => {
    const handleError = (event: ErrorEvent) => {
      if (
        event.error?.name === 'ApiKeyError' ||
        event.error?.message?.includes('API Key missing') ||
        event.error?.message?.includes('AntSK API Key')
      ) {
        setShowModelConfig(true);
        event.preventDefault();
      }
    };

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      if (
        event.reason?.name === 'ApiKeyError' ||
        event.reason?.message?.includes('API Key missing') ||
        event.reason?.message?.includes('AntSK API Key')
      ) {
        setShowModelConfig(true);
        event.preventDefault();
      }
    };

    window.addEventListener('error', handleError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);

    return () => {
      window.removeEventListener('error', handleError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, []);

  useEffect(() => {
    if (project) {
      setLogCallback((log) => {
        commitProject((prev) => {
          if (!prev || prev.id !== project.id) return prev;
          return {
            ...prev,
            renderLogs: [...(prev.renderLogs || []), log],
          };
        });
      });
    } else {
      clearLogCallback();
    }

    return () => clearLogCallback();
  }, [project?.id]);

  useEffect(() => {
    if (!project) return;

    let active = true;
    let running = false;
    const pending = new Set<AbortController>();
    const recover = async () => {
      if (running) return;
      running = true;
      try {
        const shots = project.shots.filter(
          (shot) =>
            shot.interval?.status === 'generating' &&
            (shot.interval.jobId || shot.interval.submissionKey)
        );
        for (let i = 0; i < shots.length && active; i += 4) {
          await Promise.all(
            shots.slice(i, i + 4).map(async (shot) => {
              const interval = shot.interval;
              if (!interval) return;
              const controller = new AbortController();
              pending.add(controller);
              const timeout = window.setTimeout(() => controller.abort(), 8000);
              try {
                const jobId =
                  interval.jobId ||
                  (
                    await findVideoJobByKey(interval.submissionKey!, {
                      signal: controller.signal,
                    })
                  ).jobId;
                if (!jobId) return;
                const state = await getJob(jobId, { signal: controller.signal });
                if (!active) return;
                commitProject(
                  updateForProject(project.id, (prev) =>
                    applyRecoveredVideoState(prev, shot.id, interval, jobId, state)
                  )
                );
              } catch {
                /* Retry on the next poll */
              } finally {
                window.clearTimeout(timeout);
                pending.delete(controller);
              }
            })
          );
        }
      } finally {
        running = false;
      }
    };
    void recover();
    const timer = window.setInterval(recover, 10000);
    return () => {
      active = false;
      window.clearInterval(timer);
      pending.forEach((controller) => controller.abort());
    };
  }, [
    project?.id,
    project?.shots
      .map(
        (s) =>
          `${s.id}:${s.interval?.status}:${s.interval?.jobId || ''}:${
            s.interval?.submissionKey || ''
          }`
      )
      .join('|'),
  ]);

  useEffect(() => {
    if (!project) return;

    const revision = ++saveRevisionRef.current;
    setSaveStatus('unsaved');
    setShowSaveStatus(true);
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);

    saveTimeoutRef.current = setTimeout(async () => {
      setSaveStatus('saving');
      try {
        const MAX_RENDER_LOGS = 200;
        let projectToSave = project;
        if ((projectToSave.renderLogs?.length || 0) > MAX_RENDER_LOGS) {
          const trimmedLogs = projectToSave.renderLogs.slice(-MAX_RENDER_LOGS);
          projectToSave = { ...projectToSave, renderLogs: trimmedLogs };
          commitProject((prev) => (prev === project ? projectToSave : prev));
        }

        const saved = await saveIfCurrent(
          projectToSave,
          () => projectRef.current,
          () => saveQueueRef.current(projectToSave)
        );
        if (!saved) return;
        if (saveRevisionRef.current === revision) {
          setSaveStatus('saved');
          void refreshProjectList();
        }
      } catch (e: any) {
        console.error(`[AutoSave] 保存失败:`, e?.message || e);
        if (saveRevisionRef.current === revision) setSaveStatus('unsaved');
      }
    }, 1000);

    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [project]);

  useEffect(() => {
    if (saveStatus === 'saved') {
      if (hideStatusTimeoutRef.current) clearTimeout(hideStatusTimeoutRef.current);
      hideStatusTimeoutRef.current = setTimeout(() => {
        setShowSaveStatus(false);
      }, 2000);
    } else if (saveStatus === 'saving') {
      setShowSaveStatus(true);
      if (hideStatusTimeoutRef.current) clearTimeout(hideStatusTimeoutRef.current);
    }

    return () => {
      if (hideStatusTimeoutRef.current) clearTimeout(hideStatusTimeoutRef.current);
    };
  }, [saveStatus]);

  const updateProject = (
    updates: Partial<ProjectState> | ((prev: ProjectState) => ProjectState)
  ) => {
    if (!project) return;
    commitProject(updateForProject(project.id, updates));
  };

  const saveSubmissionSnapshot = async (
    projectId: string,
    transform: (prev: ProjectState) => ProjectState
  ) => {
    const current = projectRef.current;
    if (!current || current.id !== projectId) throw new Error('项目已切换，请重新操作');
    const next = commitProject((prev) => {
      if (!prev || prev.id !== projectId) throw new Error('项目已切换，请重新操作');
      return transform(prev);
    })!;
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    ++saveRevisionRef.current;
    setSaveStatus('saving');
    try {
      await saveQueueRef.current(next);
      if (projectRef.current === next) setSaveStatus('saved');
    } catch (error) {
      if (projectRef.current?.id === projectId) setSaveStatus('unsaved');
      throw error;
    }
  };

  const setStage = (
    stage: 'script' | 'assets' | 'director' | 'export' | 'prompts' | 'canvas'
  ) => {
    if (project?.isParsingScript) {
      const ok = window.confirm(
        '分镜任务正在后台执行…切换页面后任务仍会继续，完成后自动保存。确定要切换吗？'
      );
      if (!ok) return;
    }
    if (stage !== 'director') setCanvasShotTarget(null);
    if (stage !== 'assets') setCanvasAssetTarget(null);
    updateProject({ stage });
  };

  const flushCurrentProjectBeforeSwitch = async (): Promise<boolean> => {
    if (!project) return true;
    if (hasActiveProjectWork(project)) {
      window.alert('当前项目仍有生成任务进行中或状态待确认，请先等待或处理任务后再切换项目。');
      return false;
    }
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    ++saveRevisionRef.current;
    try {
      await prepareProjectExit(
        project,
        (snapshot) => saveQueueRef.current(snapshot),
        () => projectRef.current
      );
      return true;
    } catch (e) {
      console.warn('[App] 切换前保存当前项目失败:', e);
      window.alert(e instanceof Error ? e.message : '当前项目尚未完成保存，请稍后重试。');
      return false;
    }
  };

  const handleOpenProject = async (proj: ProjectState) => {
    if (project && proj.id !== project.id) {
      const ok = await flushCurrentProjectBeforeSwitch();
      if (!ok) return;
    }
    try {
      const full = await loadFullProject(proj.id, loadProjectFromDB);
      setCanvasShotTarget(null);
      setCanvasAssetTarget(null);
      commitProject(() => ({ ...full, stage: 'canvas' }));
    } catch (e) {
      console.warn('[App] 加载完整项目失败:', e);
      window.alert('无法打开完整项目，请检查网络或登录状态后重试。');
    }
  };

  const handleCreateNewProject = async () => {
    if (project) {
      const ok = await flushCurrentProjectBeforeSwitch();
      if (!ok) return;
    }
    try {
      const fresh = createNewProjectState();
      fresh.stage = 'canvas';
      fresh.title = `新漫剧创作 ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      await saveProjectToDB(fresh);
      commitProject(() => fresh);
      void refreshProjectList();
    } catch (e) {
      console.warn('[App] 创建新项目失败:', e);
    }
  };

  const handleLoadDemoProject = async () => {
    if (project && hasActiveProjectWork(project)) {
      window.alert('当前项目仍有生成任务进行中或状态待确认，请先等待或处理任务后再加载示范工程。');
      return;
    }
    const targetId = project?.id || 'proj_' + Date.now().toString(36);
    const demo = buildDemoShowcaseProject(targetId);
    commitProject(() => demo);
    try {
      await saveProjectToDB(demo);
      void refreshProjectList();
    } catch (e) {
      console.warn('[App] 保存示范项目失败:', e);
    }
  };

  const handleExitProject = async () => {
    if (!project) return;
    try {
      if (hasActiveProjectWork(project)) {
        throw new Error(
          '项目仍有生成任务进行中或状态待确认，请先等待或处理任务，再返回项目列表。'
        );
      }
      await refreshCsrf();
      if (projectRef.current !== project)
        throw new Error('保存期间项目发生变化，请稍后再次返回项目列表。');
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      ++saveRevisionRef.current;
      await prepareProjectExit(
        project,
        (snapshot) => saveQueueRef.current(snapshot),
        () => projectRef.current
      );
      setCanvasShotTarget(null);
      setCanvasAssetTarget(null);
      commitProject(() => null);
    } catch (e) {
      setSaveStatus('unsaved');
      setShowSaveStatus(true);
      window.alert(
        e instanceof Error ? e.message : '保存失败，项目仍保持打开，请检查网络后重试。'
      );
    }
  };

  const uncertainGenerationTasks = project ? findUncertainGenerationTasks(project) : [];
  const handleResolveUncertainGeneration = () => {
    if (!project || uncertainGenerationTasks.length === 0) return;
    const confirmed = window.confirm(
      `请先到模型网关或服务商任务记录核查：\n\n${uncertainGenerationTasks
        .map((task) => `• ${task.label}`)
        .join(
          '\n'
        )}\n\n确认已核查后，只解除本地等待状态。此操作不会停止上游任务，也不会自动重试；已有项目内容和素材会保留。继续？`
    );
    if (!confirmed) return;
    const projectId = project.id;
    commitProject((prev) =>
      prev?.id === projectId ? resolveUncertainGenerationTasks(prev) : prev
    );
  };

  const renderStage = () => {
    if (!project) return null;
    if (project.stage === 'canvas') {
      return (
        <ProjectCanvas
          project={project}
          updateProject={updateProject}
          onOpenDirectorSkills={() => setShowDirectorSkills(true)}
          onOpenModelConfig={() => setShowModelConfig(true)}
          onLoadDemoProject={handleLoadDemoProject}
          onOpen={(stage, node) => {
            setCanvasShotTarget(node?.kind === 'shot' ? node.key.slice(5) : null);
            setCanvasAssetTarget(
              node?.kind === 'character' || node?.kind === 'scene'
                ? { kind: node.kind, id: node.key.slice(node.kind.length + 1) }
                : null
            );
            setStage(stage);
          }}
        />
      );
    }

    // 当处于专项子视图时，顶部统一提供返回主工作台画布的深色导航条，保证全站体验一致
    return (
      <div className="flex flex-col h-full bg-[#0b0b0e] text-zinc-100 overflow-hidden">
        <div className="h-12 shrink-0 px-5 border-b border-white/[0.08] bg-[#111116] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setStage('canvas')}
              className="px-3 py-1.5 rounded-xl bg-cyan-400/15 hover:bg-cyan-400/25 border border-cyan-400/30 text-cyan-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              返回创作工作台 (主画布)
            </button>
            <span className="text-zinc-600 text-xs">|</span>
            <span className="text-xs font-semibold text-zinc-200">{project.title}</span>
          </div>
          <button
            type="button"
            onClick={() => setShowDirectorSkills(true)}
            className="px-3 py-1.5 rounded-xl bg-[#181822] hover:bg-[#222230] border border-white/10 text-amber-300 text-xs flex items-center gap-1.5 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            导演美学库
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto">
          {project.stage === 'script' && (
            <StageScript project={project} updateProject={updateProject} />
          )}
          {project.stage === 'assets' && (
            <StageAssets
              project={project}
              updateProject={updateProject}
              initialTarget={canvasAssetTarget}
            />
          )}
          {project.stage === 'director' && (
            <StageDirector
              project={project}
              updateProject={updateProject}
              saveSubmissionSnapshot={saveSubmissionSnapshot}
              initialShotId={canvasShotTarget}
            />
          )}
          {project.stage === 'export' && <StageExport project={project} />}
          {project.stage === 'prompts' && (
            <StagePrompts project={project} updateProject={updateProject} />
          )}
        </div>
      </div>
    );
  };

  if (isMobile) {
    return (
      <div className="h-screen bg-[#0b0b0e] flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-6">
          <img src="/logo.svg" alt="Logo" className="w-20 h-20 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-white mb-2">漫剧工场</h1>
          <div className="bg-[#14141c] border border-white/10 rounded-xl p-8">
            <p className="text-zinc-300 text-base leading-relaxed mb-4">
              为了获得最佳体验，请使用 PC 端浏览器访问。
            </p>
            <p className="text-zinc-500 text-sm">
              本应用需要较大的屏幕空间和桌面级浏览器环境才能正常运行。
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <>
        {startupError && <div role="alert" className="fixed top-4 left-1/2 -translate-x-1/2 z-[250] rounded-lg bg-amber-100 px-4 py-3 text-sm text-amber-950 shadow-lg">无法加载项目，请检查网络或服务后刷新。现有项目未被替换。</div>}
        <Dashboard
          onOpenProject={handleOpenProject}
          onShowOnboarding={handleShowOnboarding}
          onShowModelConfig={handleShowModelConfig}
        />
        {showOnboarding && (
          <Onboarding
            onComplete={handleOnboardingComplete}
            onQuickStart={handleOnboardingQuickStart}
          />
        )}
        <ModelConfigModal
          isOpen={showModelConfig}
          onClose={() => setShowModelConfig(false)}
        />
      </>
    );
  }

  return (
    <div className="flex h-screen bg-[#0b0b0e] font-sans text-zinc-100 selection:bg-cyan-400/25">
      <Sidebar
        currentStage={project.stage}
        setStage={setStage}
        onExit={handleExitProject}
        projectName={project.title}
        projectId={project.id}
        directorSkillId={project.directorSkillId}
        projectList={projectList}
        onSelectProject={handleOpenProject}
        onCreateNewProject={handleCreateNewProject}
        onLoadDemoProject={handleLoadDemoProject}
        onShowOnboarding={handleShowOnboarding}
        onShowModelConfig={() => setShowModelConfig(true)}
        onShowDirectorSkills={() => setShowDirectorSkills(true)}
      />

      <main className="ml-56 flex-1 h-screen overflow-hidden relative bg-[#0b0b0e]">
        {uncertainGenerationTasks.length > 0 && (
          <section
            role="alert"
            aria-live="polite"
            className="absolute z-40 top-14 left-6 right-6 max-w-4xl rounded-xl border border-amber-400/40 bg-[#14141c]/95 p-4 pr-32 shadow-xl shadow-black/50"
          >
            <h2 className="text-sm font-semibold text-amber-200">
              有 {uncertainGenerationTasks.length} 个生成任务状态待核查
            </h2>
            <p className="mt-1 text-xs leading-5 text-zinc-300">
              页面中断后无法确认上游是否完成。先核对模型网关或服务商记录，再解除本地等待。
            </p>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-amber-200/90">
              {uncertainGenerationTasks.map((task) => (
                <li key={task.id}>{task.label}</li>
              ))}
            </ul>
            <button
              onClick={handleResolveUncertainGeneration}
              className="mt-3 min-h-9 rounded-lg border border-amber-300/40 bg-amber-400/15 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-400/25"
            >
              我已核查，解除本地等待
            </button>
          </section>
        )}
        <ErrorBoundary>{renderStage()}</ErrorBoundary>

        {showSaveStatus && (
          <div className="absolute top-3 right-4 pointer-events-none flex items-center gap-1.5 text-[11px] font-mono text-zinc-200 bg-[#181822]/90 border border-white/10 px-2.5 py-1 rounded-full backdrop-blur-xl z-50 shadow-lg">
            {saveStatus === 'saving' ? (
              <>
                <Save className="w-3 h-3 text-cyan-300 animate-pulse" />
                保存中
              </>
            ) : saveStatus === 'saved' ? (
              <>
                <CheckCircle className="w-3 h-3 text-emerald-400" />
                已保存
              </>
            ) : (
              <>
                <Save className="w-3 h-3 text-amber-300" />
                未保存
              </>
            )}
          </div>
        )}
      </main>

      {showOnboarding && (
        <Onboarding
          onComplete={handleOnboardingComplete}
          onQuickStart={handleOnboardingQuickStart}
        />
      )}

      {project && (
        <DirectorSkillsModal
          isOpen={showDirectorSkills}
          onClose={() => setShowDirectorSkills(false)}
          project={project}
          onSelectSkill={(skillId) => {
            const skill = getDirectorSkillById(skillId);
            updateProject({
              directorSkillId: skillId,
              visualStyle: `${skill.directorName} · ${skill.name}`,
            });
            setShowDirectorSkills(false);
          }}
        />
      )}

      <ModelConfigModal
        isOpen={showModelConfig}
        onClose={() => setShowModelConfig(false)}
      />
    </div>
  );
}

export default App;
