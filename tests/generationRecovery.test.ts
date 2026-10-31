import { describe, expect, it } from 'vitest';
import type { ProjectState } from '../types';
import {
  findUncertainGenerationTasks,
  keyframeGenerationTaskId,
  resolveUncertainGenerationTasks,
  scriptGenerationTaskId,
} from '../services/generationRecovery';

const project = {
  id: 'project-1',
  title: '保留标题',
  rawScript: '保留剧本',
  isParsingScript: true,
  taskStep: '正在解析',
  scriptData: { title: '既有剧本', characters: [], scenes: [], storyParagraphs: [] },
  shots: [
    {
      id: 'shot-1',
      keyframes: [
        { id: 'frame-1', type: 'start', status: 'generating', visualPrompt: '保留提示词', imageUrl: 'existing-image' },
        { id: 'frame-2', type: 'end', status: 'generating', visualPrompt: '活动任务' },
      ],
      versions: [{ id: 'version-1', kind: 'start', url: 'existing-image', prompt: '保留版本' }],
      interval: { id: 'video-1', status: 'generating', submissionKey: 'video-key', startKeyframeId: 'frame-1', endKeyframeId: 'frame-2', duration: 5, motionStrength: 1 },
    },
  ],
} as unknown as ProjectState;

describe('uncertain generation recovery', () => {
  it('lists only interrupted script and keyframe requests, not active or recoverable video jobs', () => {
    const active = keyframeGenerationTaskId('project-1', 'shot-1', 'frame-2');
    const tasks = findUncertainGenerationTasks(project, taskId => taskId === active);

    expect(tasks).toEqual([
      { id: scriptGenerationTaskId('project-1'), kind: 'script', label: '剧本解析' },
      { id: keyframeGenerationTaskId('project-1', 'shot-1', 'frame-1'), kind: 'keyframe', label: '镜头 1 · 首帧' },
    ]);
  });

  it('releases local locks only and preserves existing script, images and versions', () => {
    const next = resolveUncertainGenerationTasks(project, () => false);

    expect(next).not.toBe(project);
    expect(next.isParsingScript).toBe(false);
    expect(next.taskStep).toBeUndefined();
    expect(next.taskError).toContain('未自动重试');
    expect(next.rawScript).toBe(project.rawScript);
    expect(next.scriptData).toBe(project.scriptData);
    expect(next.shots[0].keyframes[0]).toMatchObject({ status: 'failed', imageUrl: 'existing-image', visualPrompt: '保留提示词' });
    expect(next.shots[0].versions).toBe(project.shots[0].versions);
    expect(next.shots[0].keyframes[1].status).toBe('failed');
    expect(next.shots[0].interval).toBe(project.shots[0].interval);
    expect(project.isParsingScript).toBe(true);
    expect(project.shots[0].keyframes[0].status).toBe('generating');
  });

  it('does not change projects when every generating request is still active', () => {
    const next = resolveUncertainGenerationTasks(project, () => true);
    expect(next).toBe(project);
    expect(findUncertainGenerationTasks(project, () => true)).toEqual([]);
  });
});
