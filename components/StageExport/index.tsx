// Author: forsearch | Updated: 2026-04-30
import React, { useState, useRef, useEffect } from 'react';
import { Film } from 'lucide-react';
import { ProjectState } from '../../types';
import { downloadMasterVideo, downloadSourceAssets } from '../../services/exportService';
import { mergeShotsToSingleMp4 } from '../../services/videoMerger';
import { invokeTts, listModels, makeIdempotencyKey } from '../../services/modelGatewayClient';
import { buildSubtitleCues, cuesToSrt, buildNarrationTimeline } from '../../services/subtitleService';
import { withActualVideoDurations } from '../../services/videoDuration';
import { STYLES } from './constants';
import {
  calculateEstimatedDuration,
  calculateProgress,
  getCompletedShots,
  collectRenderLogs,
  hasDownloadableAssets
} from './utils';
import StatusPanel from './StatusPanel';
import TimelineVisualizer from './TimelineVisualizer';
import ActionButtons from './ActionButtons';
import SecondaryOptions from './SecondaryOptions';
import VideoPlayerModal from './VideoPlayerModal';
import RenderLogsModal from './RenderLogsModal';
import { useAlert } from '../GlobalAlert';

interface Props {
  project: ProjectState;
}

const StageExport: React.FC<Props> = ({ project }) => {
  const { showAlert } = useAlert();
  const completedShots = getCompletedShots(project);
  const progress = calculateProgress(project);
  const estimatedDuration = calculateEstimatedDuration(project);

  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadPhase, setDownloadPhase] = useState('');
  const [downloadProgress, setDownloadProgress] = useState(0);

  const [isDownloadingAssets, setIsDownloadingAssets] = useState(false);
  const [assetsPhase, setAssetsPhase] = useState('');
  const [assetsProgress, setAssetsProgress] = useState(0);

  const [isMerging, setIsMerging] = useState(false);
  const [isPreparingSrt, setIsPreparingSrt] = useState(false);
  const srtLock = useRef(false);
  const [mergePhase, setMergePhase] = useState('');
  const [mergeProgress, setMergeProgress] = useState(0);

  // 字幕：默认烧录台词；没有台词的项目可切到「动作描述」
  const [burnSubtitles, setBurnSubtitles] = useState(true);
  const [subtitleSource, setSubtitleSource] = useState<'dialogue' | 'action'>('dialogue');
  const [dubNarration, setDubNarration] = useState(false);
  const [bgmFile, setBgmFile] = useState<File | null>(null);
  // 配音/BGM 与视频原声混合；关闭时导出音轨仅含配音/BGM（替换原声）
  const [keepOriginalAudio, setKeepOriginalAudio] = useState(false);

  const [showLogsModal, setShowLogsModal] = useState(false);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const [showVideoPlayer, setShowVideoPlayer] = useState(false);
  const [currentShotIndex, setCurrentShotIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (video && showVideoPlayer) {
      video.currentTime = 0;
      const playPromise = video.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => setIsPlaying(true))
          .catch(err => {
            console.warn('Auto-play failed:', err);
            setIsPlaying(false);
          });
      }
    }
  }, [currentShotIndex, showVideoPlayer]);

  const handlePlayPause = () => {
    const video = videoRef.current;
    if (!video) return;

    if (isPlaying) {
      video.pause();
      setIsPlaying(false);
    } else {
      video.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    }
  };

  const handlePrevShot = () => {
    if (currentShotIndex > 0) {
      setCurrentShotIndex(prev => prev - 1);
    }
  };

  const handleNextShot = () => {
    if (currentShotIndex < completedShots.length - 1) {
      setCurrentShotIndex(prev => prev + 1);
    }
  };

  const openVideoPlayer = () => {
    if (completedShots.length > 0) {
      setCurrentShotIndex(0);
      setShowVideoPlayer(true);
      setIsPlaying(true);
    }
  };

  const closeVideoPlayer = () => {
    setShowVideoPlayer(false);
    setIsPlaying(false);
    if (videoRef.current) {
      videoRef.current.pause();
    }
  };

  const handleDownloadMaster = async () => {
    if (isDownloading) return;
    if (completedShots.length === 0) {
      showAlert('还没有已渲染的视频片段，请先生成镜头视频。', { type: 'warning' });
      return;
    }

    // 部分导出提示:未全部渲染完成时告知用户导出的是已完成片段
    if (progress < 100) {
      showAlert(`当前已完成 ${completedShots.length}/${project.shots.length} 个镜头，将导出已渲染的部分。`, { type: 'info', title: '部分导出' });
    }

    setIsDownloading(true);
    setDownloadProgress(0);
    
    try {
      await downloadMasterVideo(project, (phase, prog) => {
        setDownloadPhase(phase);
        setDownloadProgress(prog);
      });
      
      setTimeout(() => {
        setIsDownloading(false);
        setDownloadPhase('');
        setDownloadProgress(0);
      }, 2000);
    } catch (error) {
      console.error('Download failed:', error);
      showAlert(`导出失败: ${error instanceof Error ? error.message : '未知错误'}`, { type: 'error' });
      setIsDownloading(false);
      setDownloadPhase('');
      setDownloadProgress(0);
    }
  };

  // 字幕与配音使用已完成的视频片段，并在导出时读取实际时长。
  const dialogueShotCount = completedShots.filter(s => (s.dialogue || '').trim()).length;
  const actionShotCount = completedShots.filter(s => (s.actionSummary || '').trim()).length;

  const handleMergeToMp4 = async () => {
    if (isMerging || completedShots.length === 0) return;
    setIsMerging(true);
    setMergeProgress(0);
    try {
      let timelineShots = completedShots;
      if (burnSubtitles || dubNarration || bgmFile) {
        setMergePhase('正在读取视频实际时长...');
        timelineShots = await withActualVideoDurations(completedShots, undefined, (done, total) => {
          setMergePhase(`正在读取视频时长 ${done}/${total}...`);
        });
      }
      // ② 配音：逐镜头 TTS（仅含台词镜头，按顺序 concat）；BGM 上传文件
      const mergeOptions: Record<string, unknown> = {};
      if (burnSubtitles) mergeOptions.subtitleCues = buildSubtitleCues(timelineShots, { useActionSummary: subtitleSource === 'action' });
      if (dubNarration) {
        const models = await listModels();
        const ttsModel = models.find(m => m.capability === 'tts');
        if (!ttsModel) throw new Error('未找到 TTS 配音模型，请先在「模型网关」配置 tts 能力模型');
        const narrationData: Uint8Array[] = [];
        const narrShots = buildNarrationTimeline(timelineShots);
        for (let i = 0; i < narrShots.length; i++) {
          setMergePhase(`配音 ${i + 1}/${narrShots.length}...`);
          setMergeProgress(Math.round(((i + 1) / narrShots.length) * 15));
          const r = await invokeTts(ttsModel.id, { prompt: narrShots[i].text }, makeIdempotencyKey('tts'));
          const res = await fetch(`/api/model-invocations/media-assets/${r.assetId}/content`);
          if (!res.ok) throw new Error(`配音音频下载失败: HTTP ${res.status}`);
          narrationData.push(new Uint8Array(await res.arrayBuffer()));
        }
        mergeOptions.narrationData = narrationData;
        mergeOptions.narrationTimings = narrShots.map(({startSeconds,durationSeconds})=>({startSeconds,durationSeconds}));
      }
      if (bgmFile) mergeOptions.bgmData = new Uint8Array(await bgmFile.arrayBuffer());
      if (dubNarration || bgmFile) mergeOptions.keepOriginalAudio = keepOriginalAudio;
      await mergeShotsToSingleMp4(
        timelineShots,
        project.scriptData?.title || project.title,
        (phase, prog) => {
          setMergePhase(phase);
          setMergeProgress(prog);
        },
        Object.keys(mergeOptions).length ? mergeOptions : undefined
      );
      setTimeout(() => {
        setIsMerging(false);
        setMergePhase('');
        setMergeProgress(0);
      }, 2000);
    } catch (error) {
      console.error('合并失败:', error);
      showAlert(`合并失败: ${error instanceof Error ? error.message : '未知错误'}`, { type: 'error' });
      setIsMerging(false);
      setMergePhase('');
      setMergeProgress(0);
    }
  };

  const handleDownloadSrt = async () => {
    if (srtLock.current) return;
    if ((subtitleSource === 'action' ? actionShotCount : dialogueShotCount) === 0) {
      showAlert('没有可用的字幕内容：镜头缺台词或未渲染完成。可把字幕源切换为「动作描述」再试。', { type: 'warning' });
      return;
    }
    srtLock.current = true;
    setIsPreparingSrt(true);
    let cues;
    try {
      const shots = await withActualVideoDurations(completedShots);
      cues = buildSubtitleCues(shots, { useActionSummary: subtitleSource === 'action' });
    } catch (error) {
      showAlert(`字幕导出失败：${error instanceof Error ? error.message : '无法读取视频时长'}`, { type: 'error' });
      return;
    } finally {
      srtLock.current = false;
      setIsPreparingSrt(false);
    }
    const blob = new Blob([cuesToSrt(cues)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.scriptData?.title || project.title || 'master'}.srt`;
    try {
      document.body.appendChild(a);
      a.click();
    } catch (error) {
      showAlert(`字幕下载失败：${error instanceof Error ? error.message : '未知错误'}`, { type: 'error' });
    } finally {
      a.remove();
      URL.revokeObjectURL(url);
    }
  };

  const handleDownloadAssets = async () => {
    if (isDownloadingAssets) return;
    
    if (!hasDownloadableAssets(project)) {
      showAlert('没有可下载的资源。请先生成角色、场景或镜头素材。', { type: 'warning' });
      return;
    }
    
    setIsDownloadingAssets(true);
    setAssetsProgress(0);
    
    try {
      await downloadSourceAssets(project, (phase, prog) => {
        setAssetsPhase(phase);
        setAssetsProgress(prog);
      });
      
      setTimeout(() => {
        setIsDownloadingAssets(false);
        setAssetsPhase('');
        setAssetsProgress(0);
      }, 2000);
    } catch (error) {
      console.error('Assets download failed:', error);
      showAlert(`下载源资源失败: ${error instanceof Error ? error.message : '未知错误'}`, { type: 'error' });
      setIsDownloadingAssets(false);
      setAssetsPhase('');
      setAssetsProgress(0);
    }
  };

  return (
    <div className={STYLES.container}>
      <div className={STYLES.header.container}>
        <div className="flex items-center gap-4">
          <h2 className={STYLES.header.title}>
            <Film className="w-5 h-5 text-cyan-300" />
            制片导出
            <span className={STYLES.header.subtitle}>Rendering & Export</span>
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <span className={STYLES.header.status}>
            Status: {progress === 100 ? 'READY' : 'IN PROGRESS'}
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-8 md:p-12">
        <div className="max-w-6xl mx-auto space-y-8">
          
          <div>
            <StatusPanel 
              project={project}
              progress={progress}
              estimatedDuration={estimatedDuration}
            />
            
            <TimelineVisualizer shots={project.shots} />
            
            <ActionButtons
              completedShotsCount={completedShots.length}
              totalShots={project.shots.length}
              progress={progress}
              downloadState={{
                isDownloading,
                phase: downloadPhase,
                progress: downloadProgress
              }}
              onPreview={openVideoPlayer}
              onDownloadMaster={handleDownloadMaster}
            />

            {/* 合并为单个 MP4（ffmpeg.wasm 浏览器端合并） */}
            <div className="mt-4 p-4 bg-white/[0.025] border border-white/10 rounded-2xl">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <div className="text-sm font-bold text-white">合并为单个 MP4</div>
                  <div className="text-[10px] text-zinc-500 mt-0.5">
                    把已渲染的 {completedShots.length} 个片段合并成一个长视频
                  </div>
                </div>
                <button
                  onClick={handleMergeToMp4}
                  disabled={completedShots.length === 0 || isMerging}
                  className={`px-4 py-2 text-xs font-bold rounded-xl flex items-center gap-2 transition-all ${
                    completedShots.length === 0 || isMerging
                      ? 'bg-white/[0.05] text-slate-500 cursor-not-allowed border border-white/10'
                      : 'bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 hover:from-emerald-300 hover:to-teal-400 shadow-lg shadow-emerald-500/20'
                  }`}
                >
                  {isMerging ? '合并中...' : '合并导出 MP4'}
                </button>
              </div>
              {completedShots.length > 0 && (
                <div className="mb-3 pt-3 border-t border-white/5 flex items-center justify-between gap-2 flex-wrap">
                  <label className="flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={burnSubtitles}
                      onChange={(e) => setBurnSubtitles(e.target.checked)}
                      className="accent-cyan-400 w-3.5 h-3.5"
                    />
                    烧录字幕
                    <span className="text-zinc-500">
                      {subtitleSource === 'dialogue'
                        ? dialogueShotCount > 0
                          ? `（${dialogueShotCount} 条台词）`
                          : '（镜头没有台词，可改用动作描述）'
                        : `（${actionShotCount} 条动作描述）`}
                    </span>
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dubNarration}
                      onChange={(e) => setDubNarration(e.target.checked)}
                      className="accent-cyan-400 w-3.5 h-3.5"
                    />
                    AI 配音（TTS）
                    <span className="text-zinc-500">（按镜头时间安排）</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer">
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={(e) => setBgmFile(e.target.files?.[0] ?? null)}
                      className="text-[10px] text-zinc-400 file:mr-1 file:px-1.5 file:py-0.5 file:rounded file:border-0 file:bg-zinc-700 file:text-zinc-200"
                    />
                    BGM
                  </label>
                  {(dubNarration || bgmFile) && (
                    <>
                      <label className="flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={keepOriginalAudio}
                          onChange={(e) => setKeepOriginalAudio(e.target.checked)}
                          className="accent-cyan-400 w-3.5 h-3.5"
                        />
                        保留视频原声
                        <span className="text-zinc-500">（与配音/BGM 混合）</span>
                      </label>
                      <p className={`text-xs ${keepOriginalAudio ? 'text-emerald-300' : 'text-amber-300'}`}>
                        {keepOriginalAudio
                          ? '导出音轨 = 视频原声 + 配音/BGM 混合（自动限幅防爆音）。'
                          : '添加配音或背景音乐时，导出音轨将由所选配音和背景音乐组成，不包含视频原声。'}
                      </p>
                    </>
                  )}
                  <div className="flex items-center gap-2">
                    <select
                      value={subtitleSource}
                      onChange={(e) => setSubtitleSource(e.target.value as 'dialogue' | 'action')}
                      className="bg-slate-950/70 border border-white/10 rounded-lg px-2 py-1.5 text-[11px] text-zinc-200 focus:outline-none focus:border-cyan-400/40"
                    >
                      <option value="dialogue">字幕源：台词</option>
                      <option value="action">字幕源：动作描述</option>
                    </select>
                    <button
                      onClick={handleDownloadSrt}
                      disabled={isPreparingSrt}
                      className="px-2.5 py-1.5 text-[11px] rounded-lg border border-white/10 text-zinc-300 hover:bg-white/5 transition-colors"
                    >
                      {isPreparingSrt ? '正在准备字幕…' : '下载 SRT'}
                    </button>
                  </div>
                </div>
              )}
              {isMerging && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] text-zinc-400 font-mono">
                    <span>{mergePhase}</span>
                    <span>{mergeProgress}%</span>
                  </div>
                  <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-400 to-teal-500 transition-all duration-300"
                      style={{ width: `${mergeProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          <SecondaryOptions
            assetsDownloadState={{
              isDownloading: isDownloadingAssets,
              phase: assetsPhase,
              progress: assetsProgress
            }}
            onDownloadAssets={handleDownloadAssets}
            onShowLogs={() => setShowLogsModal(true)}
          />

        </div>
      </div>

      {showVideoPlayer && completedShots.length > 0 && (
        <VideoPlayerModal
          completedShots={completedShots}
          currentShotIndex={currentShotIndex}
          isPlaying={isPlaying}
          project={project}
          onClose={closeVideoPlayer}
          onPlayPause={handlePlayPause}
          onPrevShot={handlePrevShot}
          onNextShot={handleNextShot}
          onShotChange={setCurrentShotIndex}
          videoRef={videoRef}
        />
      )}

      {showLogsModal && (
        <RenderLogsModal
          logs={collectRenderLogs(project)}
          expandedLogId={expandedLogId}
          onClose={() => setShowLogsModal(false)}
          onToggleExpand={(logId) => setExpandedLogId(expandedLogId === logId ? null : logId)}
        />
      )}
    </div>
  );
};

export default StageExport;
