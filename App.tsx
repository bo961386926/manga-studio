// Author: forsearch | Updated: 2026-04-30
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
import ErrorBoundary from './components/ErrorBoundary';
import { ProjectState } from './types';
import { Save, CheckCircle, X } from 'lucide-react';
import { saveProjectToDB, loadProjectFromDB } from './services/storageService';
import { commitProjectUpdate, updateForProject } from './services/projectUpdateScope';
import { createProjectSaveQueue, saveIfCurrent } from './services/projectSaveQueue';
import { hasActiveProjectWork, loadFullProject, prepareProjectExit } from './services/projectNavigation';
import { refreshCsrf } from './services/authClient';
import { setLogCallback, clearLogCallback } from './services/renderLogService';
import { initRegistry } from './services/modelRegistry';
import { findVideoJobByKey, getJob } from './services/modelGatewayClient';
import { applyRecoveredVideoState } from './services/videoRecovery';
import { findUncertainGenerationTasks, resolveUncertainGenerationTasks } from './services/generationRecovery';

function App() {
  const [project, setProject] = useState<ProjectState | null>(null);
  const [canvasShotTarget, setCanvasShotTarget] = useState<string | null>(null);
  const [canvasAssetTarget, setCanvasAssetTarget] = useState<{kind:'character'|'scene';id:string}|null>(null);
  const projectRef = useRef<ProjectState | null>(null);
  const commitProject = (update: (prev: ProjectState | null) => ProjectState | null) =>
    commitProjectUpdate(projectRef, setProject, update);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved'>('saved');
  const [showSaveStatus, setShowSaveStatus] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showModelConfig, setShowModelConfig] = useState(false);
  
  const saveTimeoutRef = useRef<any>(null);
  const saveQueueRef = useRef(createProjectSaveQueue(saveProjectToDB));
  const saveRevisionRef = useRef(0);
  const hideStatusTimeoutRef = useRef<any>(null);

  useEffect(() => {
    const checkMobile = () => {
      const isMobileDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth < 1024;
      setIsMobile(isMobileDevice);
    };
    
    checkMobile();
    window.addEventListener('resize', checkMobile);
    
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    // 从数据库初始化模型配置（模型与凭据在服务端网关管理，浏览器不持密钥）
    initRegistry();
    if (shouldShowOnboarding()) {
      setShowOnboarding(true);
    }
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
      if (event.error?.name === 'ApiKeyError' || 
          event.error?.message?.includes('API Key missing') ||
          event.error?.message?.includes('AntSK API Key')) {
        console.warn('🔐 检测到 API Key 错误，请配置 API Key...');
        setShowModelConfig(true);
        event.preventDefault();
      }
    };

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      if (event.reason?.name === 'ApiKeyError' ||
          event.reason?.message?.includes('API Key missing') ||
          event.reason?.message?.includes('AntSK API Key')) {
        console.warn('🔐 检测到 API Key 错误，请配置 API Key...');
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
        commitProject(prev => {
          if (!prev || prev.id !== project.id) return prev;
          return {
            ...prev,
            renderLogs: [...(prev.renderLogs || []), log]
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
        const shots = project.shots.filter(shot => shot.interval?.status === 'generating' && (shot.interval.jobId || shot.interval.submissionKey));
        for (let i = 0; i < shots.length && active; i += 4) {
          await Promise.all(shots.slice(i, i + 4).map(async shot => {
          const interval = shot.interval;
          if (!interval) return;
          const controller = new AbortController();
          pending.add(controller);
          const timeout = window.setTimeout(() => controller.abort(), 8000);
          try {
            const jobId = interval.jobId || (await findVideoJobByKey(interval.submissionKey!, {signal:controller.signal})).jobId;
            if (!jobId) return;
            const state = await getJob(jobId, {signal:controller.signal});
            if (!active) return;
            commitProject(updateForProject(project.id, prev => applyRecoveredVideoState(prev, shot.id, interval, jobId, state)));
          } catch { /* Retry on the next poll; absence does not prove failure. */ }
          finally { window.clearTimeout(timeout); pending.delete(controller); }
          }));
        }
      } finally { running = false; }
    };
    void recover();
    const timer = window.setInterval(recover, 10000);
    return () => { active = false; window.clearInterval(timer); pending.forEach(controller => controller.abort()); };
  }, [project?.id, project?.shots.map(s => `${s.id}:${s.interval?.status}:${s.interval?.jobId || ''}:${s.interval?.submissionKey || ''}`).join('|')]);

  useEffect(() => {
    if (!project) return;

    const revision = ++saveRevisionRef.current;
    setSaveStatus('unsaved');
    setShowSaveStatus(true);
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);

    saveTimeoutRef.current = setTimeout(async () => {
      setSaveStatus('saving');
      try {
        // ═══ 自动保存前修剪 renderLogs，防止日志无限增长导致 payload 过大 ═══
        const MAX_RENDER_LOGS = 200;
        let projectToSave = project;
        if ((projectToSave.renderLogs?.length || 0) > MAX_RENDER_LOGS) {
          const trimmedLogs = projectToSave.renderLogs.slice(-MAX_RENDER_LOGS);
          projectToSave = { ...projectToSave, renderLogs: trimmedLogs };
          commitProject(prev => prev === project ? projectToSave : prev);
          console.log(`[AutoSave] renderLogs 已修剪: ${project.renderLogs.length} → ${MAX_RENDER_LOGS}`);
        }

        const payloadSize = JSON.stringify(projectToSave).length;
        console.log(`[AutoSave] 开始保存项目 "${projectToSave.title}", payload 大小: ${(payloadSize / 1024 / 1024).toFixed(2)}MB`);
        const saved = await saveIfCurrent(projectToSave, () => projectRef.current, () => saveQueueRef.current(projectToSave));
        if (!saved) return;
        const elapsed = Date.now();
        console.log(`[AutoSave] 保存成功 (${(Date.now() - elapsed + 1000).toFixed(0)}ms)`); // approximate
        if (saveRevisionRef.current === revision) setSaveStatus('saved');
      } catch (e: any) {
        // ═══ 保存失败不影响 UI，仅记录错误日志 ═══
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


  const updateProject = (updates: Partial<ProjectState> | ((prev: ProjectState) => ProjectState)) => {
    if (!project) return;
    commitProject(updateForProject(project.id, updates));
  };

  const saveSubmissionSnapshot = async (projectId: string, transform: (prev: ProjectState) => ProjectState) => {
    const current = projectRef.current;
    if (!current || current.id !== projectId) throw new Error('项目已切换，请重新操作');
    const next = commitProject(prev => {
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


  const setStage = (stage: 'script' | 'assets' | 'director' | 'export' | 'prompts' | 'canvas') => {
    // 任务进行中时切换页面会提示(任务仍在后台执行,完成后自动保存)
    if (project?.isParsingScript) {
      const ok = window.confirm('分镜任务正在后台执行…切换页面后任务仍会继续，完成后自动保存。确定要切换吗？');
      if (!ok) return;
    }
    if (stage !== 'director') setCanvasShotTarget(null);
    if (stage !== 'assets') setCanvasAssetTarget(null);
    updateProject({ stage });
  };

  const handleOpenProject = async (proj: ProjectState) => {
    try {
      const full = await loadFullProject(proj.id, loadProjectFromDB);
      setCanvasShotTarget(null);
      setCanvasAssetTarget(null);
      commitProject(() => full);
    } catch (e) {
      console.warn('[App] 加载完整项目失败:', e);
      window.alert('无法打开完整项目，请检查网络或登录状态后重试。');
    }
  };

  const handleExitProject = async () => {
    if (!project) return;
    try {
      if (hasActiveProjectWork(project)) {
        throw new Error('项目仍有生成任务进行中或状态待确认，请先等待或处理任务，再返回项目列表。');
      }
      await refreshCsrf();
      if (projectRef.current !== project) throw new Error('保存期间项目发生变化，请稍后再次返回项目列表。');
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      ++saveRevisionRef.current;
      await prepareProjectExit(project, snapshot => saveQueueRef.current(snapshot), () => projectRef.current);
      setCanvasShotTarget(null);
      setCanvasAssetTarget(null);
      commitProject(() => null);
    } catch (e) {
      setSaveStatus('unsaved');
      setShowSaveStatus(true);
      window.alert(e instanceof Error ? e.message : '保存失败，项目仍保持打开，请检查网络后重试。');
    }
  };

  const uncertainGenerationTasks = project ? findUncertainGenerationTasks(project) : [];
  const handleResolveUncertainGeneration = () => {
    if (!project || uncertainGenerationTasks.length === 0) return;
    const confirmed = window.confirm(
      `请先到模型网关或服务商任务记录核查：\n\n${uncertainGenerationTasks.map(task => `• ${task.label}`).join('\n')}\n\n确认已核查后，只解除本地等待状态。此操作不会停止上游任务，也不会自动重试；已有项目内容和素材会保留。继续？`,
    );
    if (!confirmed) return;
    const projectId = project.id;
    commitProject(prev => prev?.id === projectId ? resolveUncertainGenerationTasks(prev) : prev);
  };

  const renderStage = () => {
    if (!project) return null;
    switch (project.stage) {
      case 'canvas':
        return <ProjectCanvas project={project} updateProject={updateProject} onOpen={(stage, node) => { setCanvasShotTarget(node?.kind === 'shot' ? node.key.slice(5) : null); setCanvasAssetTarget(node?.kind === 'character' || node?.kind === 'scene' ? {kind:node.kind,id:node.key.slice(node.kind.length+1)} : null); setStage(stage); }} />;
      case 'script':
        return <StageScript project={project} updateProject={updateProject} />;
      case 'assets':
        return <StageAssets project={project} updateProject={updateProject} initialTarget={canvasAssetTarget} />;
      case 'director':
        return <StageDirector project={project} updateProject={updateProject} saveSubmissionSnapshot={saveSubmissionSnapshot} initialShotId={canvasShotTarget} />;
      case 'export':
        return <StageExport project={project} />;
      case 'prompts':
        return <StagePrompts project={project} updateProject={updateProject} />;
      default:
        return <div className="text-white">未知阶段</div>;
    }
  };

  if (isMobile) {
    return (
      <div className="h-screen bg-[#050505] flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-6">
          <img src="/logo.svg" alt="Logo" className="w-20 h-20 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-white mb-2">漫剧工场</h1>
          <div className="bg-[#0A0A0A] border border-zinc-800 rounded-xl p-8">
            <p className="text-zinc-400 text-base leading-relaxed mb-4">
              为了获得最佳体验，请使用 PC 端浏览器访问。
            </p>
            <p className="text-zinc-600 text-sm">
              本应用需要较大的屏幕空间和桌面级浏览器环境才能正常运行。
            </p>
          </div>
          <div className="text-xs text-zinc-700">
            <a href="https://coderx.me/" target="_blank" rel="noreferrer" className="hover:text-indigo-400 transition-colors">
              访问产品首页了解更多
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (!project) {
    return (
       <>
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
    <div className="flex h-screen bg-[radial-gradient(circle_at_top_left,_rgba(56,189,248,0.16),_transparent_32%),radial-gradient(circle_at_bottom_right,_rgba(168,85,247,0.16),_transparent_34%),linear-gradient(135deg,_#07111f_0%,_#120b1f_48%,_#07130f_100%)] font-sans text-slate-100 selection:bg-cyan-400/25">
      <Sidebar 
        currentStage={project.stage} 
        setStage={setStage} 
        onExit={handleExitProject} 
        projectName={project.title}
        onShowOnboarding={handleShowOnboarding}
        onShowModelConfig={() => setShowModelConfig(true)}
      />
      
      <main className="ml-72 flex-1 h-screen overflow-hidden relative">
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.035)_1px,_transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.035)_1px,_transparent_1px)] bg-[size:48px_48px] opacity-25" />
        {uncertainGenerationTasks.length > 0 && (
          <section role="alert" aria-live="polite" className="absolute z-40 top-14 left-6 right-6 max-w-4xl rounded-xl border border-amber-300/40 bg-slate-950/95 p-4 pr-32 shadow-xl shadow-black/30">
            <h2 className="text-sm font-semibold text-amber-100">有 {uncertainGenerationTasks.length} 个生成任务状态待核查</h2>
            <p className="mt-1 text-xs leading-5 text-slate-200">页面中断后无法确认上游是否完成。先核对模型网关或服务商记录，再解除本地等待。解除不会停止上游任务，也不会自动重试；已有内容会保留。</p>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-amber-100/90">
              {uncertainGenerationTasks.map(task => <li key={task.id}>{task.label}</li>)}
            </ul>
            <button onClick={handleResolveUncertainGeneration} className="mt-3 min-h-11 rounded-lg border border-amber-200/40 bg-amber-200/10 px-3 py-2 text-xs font-semibold text-amber-50 hover:bg-amber-200/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-200">
              我已核查，解除本地等待
            </button>
          </section>
        )}
        <ErrorBoundary>
          {renderStage()}
        </ErrorBoundary>
        
        {showSaveStatus && (
          <div className="absolute top-4 right-6 pointer-events-none flex items-center gap-2 text-xs font-mono text-cyan-100 bg-slate-950/60 border border-cyan-300/20 px-3 py-1.5 rounded-full backdrop-blur-xl z-50 animate-in fade-in slide-in-from-top-2 duration-200 shadow-lg shadow-cyan-500/10">
             {saveStatus === 'saving' ? (
               <>
                 <Save className="w-3 h-3 animate-pulse" />
                 保存中...
               </>
             ) : saveStatus === 'saved' ? (
               <>
                 <CheckCircle className="w-3 h-3 text-emerald-400" />
                 已保存
               </>
             ) : (
               <>
                 <Save className="w-3 h-3 text-amber-300" />
                 尚未保存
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

      <ModelConfigModal
        isOpen={showModelConfig}
        onClose={() => setShowModelConfig(false)}
      />
    </div>
  );
}

export default App;
