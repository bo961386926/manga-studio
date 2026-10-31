import type { ProjectState } from '../types';
import { isGenerationTaskActive } from './generationTaskRegistry';

export type UncertainGenerationTask = {
  id: string;
  kind: 'script' | 'keyframe';
  label: string;
};

type IsTaskActive = (taskId: string) => boolean;

const taskId = (...parts: string[]) => parts.map(part => encodeURIComponent(part)).join(':');

export const scriptGenerationTaskId = (projectId: string) => taskId('script', projectId);
export const keyframeGenerationTaskId = (projectId: string, shotId: string, keyframeId: string) =>
  taskId('keyframe', projectId, shotId, keyframeId);

export function findUncertainGenerationTasks(
  project: ProjectState,
  isActive: IsTaskActive = isGenerationTaskActive,
): UncertainGenerationTask[] {
  const tasks: UncertainGenerationTask[] = [];
  if (project.isParsingScript) {
    const id = scriptGenerationTaskId(project.id);
    if (!isActive(id)) tasks.push({ id, kind: 'script', label: '剧本解析' });
  }

  (project.shots || []).forEach((shot, shotIndex) => {
    (shot.keyframes || []).forEach(frame => {
      if (frame.status !== 'generating') return;
      const id = keyframeGenerationTaskId(project.id, shot.id, frame.id);
      if (!isActive(id)) tasks.push({
        id,
        kind: 'keyframe',
        label: `镜头 ${shotIndex + 1} · ${frame.type === 'start' ? '首帧' : '尾帧'}`,
      });
    });
  });

  return tasks;
}

const RECOVERY_NOTE = '任务状态已解除；上游是否仍在运行需要单独核查，系统未自动重试。';

export function resolveUncertainGenerationTasks(
  project: ProjectState,
  isActive: IsTaskActive = isGenerationTaskActive,
): ProjectState {
  const uncertain = findUncertainGenerationTasks(project, isActive);
  if (uncertain.length === 0) return project;

  const uncertainIds = new Set(uncertain.map(task => task.id));
  const hasScriptTask = uncertain.some(task => task.kind === 'script');
  const priorError = project.taskError?.trim();
  const taskError = priorError?.includes(RECOVERY_NOTE)
    ? priorError
    : [priorError, RECOVERY_NOTE].filter(Boolean).join('\n');

  return {
    ...project,
    isParsingScript: hasScriptTask ? false : project.isParsingScript,
    taskStep: hasScriptTask ? undefined : project.taskStep,
    taskError,
    shots: (project.shots || []).map(shot => ({
      ...shot,
      keyframes: (shot.keyframes || []).map(frame =>
        uncertainIds.has(keyframeGenerationTaskId(project.id, shot.id, frame.id))
          ? { ...frame, status: 'failed' }
          : frame,
      ),
    })),
  };
}
