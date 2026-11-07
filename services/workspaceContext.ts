import type {
  AgentRevisionProposal,
  Character,
  ProjectState,
  Scene,
  SeriesProfile,
  Shot,
  WorkspaceActivity,
  WorkspaceScope,
} from '../types';
import { captureShotInputs, shotStatus } from './shotVersions';
import { buildDirectorSkillPromptBlock } from './directorSkills';

export interface WorkspaceContext {
  title: string;
  description: string;
  references: { label: string; url: string }[];
}

export function getCharacterPrimaryLook(character: Character): {
  imageUrl?: string;
  name: string;
  prompt?: string;
} {
  if (character.primaryVariationId) {
    const variation = character.variations.find((v) => v.id === character.primaryVariationId);
    if (variation) {
      return {
        imageUrl: variation.referenceImage || character.referenceImage,
        name: variation.name,
        prompt: variation.visualPrompt || character.visualPrompt,
      };
    }
  }
  return {
    imageUrl: character.referenceImage,
    name: `${character.name} (默认)`,
    prompt: character.visualPrompt,
  };
}

export function findAffectedShots(
  project: ProjectState,
  scope: WorkspaceScope
): { shot: Shot; index: number; reasons: string[] }[] {
  if (scope.kind === 'shot') {
    const index = project.shots.findIndex((s) => s.id === scope.id);
    return index >= 0 ? [{ shot: project.shots[index], index, reasons: ['当前镜头自身'] }] : [];
  }

  const results: { shot: Shot; index: number; reasons: string[] }[] = [];
  project.shots.forEach((shot, index) => {
    const reasons: string[] = [];
    if (scope.kind === 'character') {
      const char = project.scriptData?.characters.find((c) => String(c.id) === scope.id);
      if (shot.characters?.some((cid) => String(cid) === scope.id)) {
        reasons.push(`引用了角色：${char?.name || scope.id}`);
      }
    } else if (scope.kind === 'scene') {
      const sc = project.scriptData?.scenes.find((s) => String(s.id) === scope.id);
      if (String(shot.sceneId) === scope.id) {
        reasons.push(`引用了场景：${sc?.location || scope.id}`);
      }
    }
    if (reasons.length > 0) {
      results.push({ shot, index, reasons });
    }
  });
  return results;
}

export function markScopeImpactedShots(
  project: ProjectState,
  scope: WorkspaceScope,
  note?: string
): ProjectState {
  const affected = findAffectedShots(project, scope);
  if (!affected.length) return project;
  const affectedIds = new Set(affected.map((a) => a.shot.id));

  return {
    ...project,
    shots: project.shots.map((shot) =>
      affectedIds.has(shot.id)
        ? {
            ...shot,
            mediaNeedsReview: true,
            reviewNotes: note || '引用资产已变更，建议复核素材',
          }
        : shot
    ),
  };
}

export function clearShotReviewMark(project: ProjectState, shotId: string): ProjectState {
  return {
    ...project,
    shots: project.shots.map((shot) =>
      shot.id === shotId
        ? {
            ...shot,
            mediaNeedsReview: false,
            reviewNotes: undefined,
          }
        : shot
    ),
  };
}

export function getWorkspaceContext(
  project: ProjectState,
  scope: WorkspaceScope
): WorkspaceContext | null {
  if (scope.kind === 'shot') {
    const index = project.shots.findIndex((s) => s.id === scope.id);
    if (index < 0) return null;
    const shot = project.shots[index];
    return {
      title: `镜头 ${index + 1}`,
      description: shot.actionSummary,
      references: captureShotInputs(shot, project.scriptData).references,
    };
  }
  if (scope.kind === 'character') {
    const character = project.scriptData?.characters.find((c) => String(c.id) === scope.id);
    if (!character) return null;
    const primaryLook = getCharacterPrimaryLook(character);
    return {
      title: character.name,
      description: character.visualPrompt || character.personality,
      references: primaryLook.imageUrl
        ? [{ label: `角色主参考 (${primaryLook.name})`, url: primaryLook.imageUrl }]
        : [],
    };
  }
  const scene = project.scriptData?.scenes.find((s) => String(s.id) === scope.id);
  return scene
    ? {
        title: scene.location,
        description: [scene.time, scene.atmosphere, scene.visualPrompt].filter(Boolean).join(' · '),
        references: scene.referenceImage ? [{ label: '场景参考', url: scene.referenceImage }] : [],
      }
    : null;
}

/** A model cannot widen the user's explicit object selection. Enforced again on apply. */
export function revisionWithinScope(
  project: ProjectState,
  draft: Pick<AgentRevisionProposal, 'characters' | 'scenes' | 'shots'>,
  scope: WorkspaceScope
): boolean {
  if (!getWorkspaceContext(project, scope)) return false;
  if (
    scope.kind === 'shot' &&
    shotStatus(project.shots.find((s) => s.id === scope.id)!) === 'generating'
  )
    return false;
  const entries = { character: draft.characters, scene: draft.scenes, shot: draft.shots };
  return Object.entries(entries).every(([kind, items]) =>
    kind === scope.kind ? items.length === 1 && items[0].id === scope.id : items.length === 0
  );
}

export function appendWorkspaceActivity(
  project: ProjectState,
  activity: WorkspaceActivity
): ProjectState {
  const history = project.workspaceActivities || [];
  const exists = history.some((item) => item.id === activity.id);
  return {
    ...project,
    workspaceActivities: exists
      ? history.map((item) => (item.id === activity.id ? activity : item))
      : [...history, activity],
  };
}

export function buildContinuityPrompt(project: ProjectState, shot: Shot): string {
  const index = project.shots.findIndex((s) => s.id === shot.id);
  const previous = index > 0 ? project.shots[index - 1].continuity?.endState?.trim() : '';
  const { constraints, startState, endState, staging, propsInUse } = shot.continuity || {};
  const lines = [
    staging?.trim() && `站位与构图：${staging.trim()}`,
    propsInUse && propsInUse.length > 0 && `道具状态：${propsInUse.join('、')}`,
    previous && `上一镜头结束状态：${previous}`,
    startState?.trim() && `本镜头开始状态：${startState.trim()}`,
    constraints?.trim() && `必须保持：${constraints.trim()}`,
    endState?.trim() && `本镜头结束状态：${endState.trim()}`,
  ].filter(Boolean);
  return lines.length
    ? `连续性要求（如与画面描述冲突，先保持人物、道具与状态连续）：\n${lines.join('\n')}`
    : '';
}

const CONTEXT_START = '\n\n<!-- manga-production-context -->';
export function withShotProductionContext(
  project: ProjectState,
  shot: Shot,
  prompt: string,
  purpose: 'image' | 'video'
): string {
  const base = prompt.replace(/\n\n<!-- manga-production-context -->[\s\S]*?<!-- \/manga-production-context -->/g, '').split(CONTEXT_START)[0];
  const continuity = buildContinuityPrompt(project, shot);
  const dialogue =
    purpose === 'video' && shot.dialogue?.trim()
      ? `对白（${project.language || '中文'}，保持原句，不重复上一镜头）：${shot.dialogue.trim()}`
      : '';
  const directorSkill = project.directorSkillId ? buildDirectorSkillPromptBlock(project.directorSkillId) : '';
  const context = [directorSkill, continuity, dialogue].filter(Boolean).join("\n");
  return context ? `${base}${CONTEXT_START}\n${context}\n<!-- /manga-production-context -->` : base;
}

export interface ProductionCheck {
  kind: 'no-shots' | 'missing-video' | 'missing-reference' | 'generating' | 'changed-input' | 'audio-mix';
  shotId?: string;
  message: string;
}
export function getProductionChecks(project: ProjectState): ProductionCheck[] {
  const checks: ProductionCheck[] = [];

  if (project.shots.length === 0) {
    checks.push({ kind: 'no-shots', message: '尚无分镜，请先创建分镜并生成视频。' });
  }

  // 音频平衡检查
  if (
    project.exportSettings?.bgmVolume !== undefined &&
    project.exportSettings.bgmVolume > 0.3
  ) {
    checks.push({
      kind: 'audio-mix',
      message: `背景音乐音量偏高 (${Math.round(project.exportSettings.bgmVolume * 100)}%)，可能掩盖对白，建议调整至 20%~25%`,
    });
  }

  for (let index = 0; index < project.shots.length; index++) {
    const shot = project.shots[index];
    const add = (kind: ProductionCheck['kind'], text: string) =>
      checks.push({ kind, shotId: shot.id, message: `镜头 ${index + 1}：${text}` });

    if (!shot.interval?.videoUrl) add('missing-video', '尚无可用视频');
    if (
      shot.interval?.status === 'generating' ||
      shot.keyframes?.some((k) => k.status === 'generating')
    )
      add('generating', '仍有生成任务');
    if (!project.scriptData?.scenes.some((s) => String(s.id) === String(shot.sceneId)))
      add('missing-reference', '场景引用缺失');
    for (const id of shot.characters || []) {
      if (!project.scriptData?.characters.some((c) => String(c.id) === String(id)))
        add('missing-reference', `角色 ${id} 引用缺失`);
    }
    const version = shot.versions?.find(
      (v) => v.kind === 'video' && v.url === shot.interval?.videoUrl
    );
    const currentInputs = captureShotInputs(shot, project.scriptData);
    if (
      shot.mediaNeedsReview ||
      (version?.inputs &&
        (version.inputs.sceneId !== shot.sceneId ||
          JSON.stringify(version.inputs.characters.map((c) => [c.id, c.variationId])) !==
            JSON.stringify(currentInputs.characters.map((c) => [c.id, c.variationId])) ||
          (version.inputs.text &&
            JSON.stringify(version.inputs.text) !== JSON.stringify(currentInputs.text))))
    ) {
      add(
        'changed-input',
        shot.reviewNotes || '当前设定与已选素材的制作记录不同，请复核或重新制作'
      );
    }
  }

  return checks;
}

export function generateDeliverySummary(project: ProjectState): string {
  const characters = project.scriptData?.characters || [];
  const scenes = project.scriptData?.scenes || [];
  const lines: string[] = [
    `# 《${project.title}》成片剪辑与交付摘要`,
    `生成时间：${new Date().toLocaleString()}`,
    `作品语言：${project.language || '中文'} | 风格：${project.visualStyle || '未指定'} | 目标时长：${project.targetDuration || '未指定'}`,
    '',
    `## 一、资产清单`,
    `- 角色 (${characters.length} 个)：${characters.map((c) => `${c.name}${c.props?.length ? ` (专属道具: ${c.props.join('、')})` : ''}`).join('；') || '无'}`,
    `- 场景 (${scenes.length} 个)：${scenes.map((s) => `${s.location} (${s.time})`).join('；') || '无'}`,
    '',
    `## 二、镜头剪辑与选用版本`,
  ];

  project.shots.forEach((shot, index) => {
    const scene = scenes.find((s) => String(s.id) === String(shot.sceneId));
    const chars = characters.filter((c) => shot.characters?.includes(c.id));
    const version = shot.versions?.find(
      (v) => v.kind === 'video' && v.url === shot.interval?.videoUrl
    );

    lines.push(`### 镜头 ${index + 1} (${shot.cameraMovement || '固定'})`);
    lines.push(`- 动作描述：${shot.actionSummary}`);
    if (shot.dialogue) lines.push(`- 对白：${shot.dialogue}`);
    lines.push(`- 场景/人物：${scene?.location || '未指定'} | ${chars.map((c) => c.name).join('、') || '无'}`);
    if (shot.continuity?.staging) lines.push(`- 站位构图：${shot.continuity.staging}`);
    if (shot.continuity?.propsInUse?.length) lines.push(`- 道具状态：${shot.continuity.propsInUse.join('、')}`);
    lines.push(`- 采用视频：${shot.interval?.videoUrl ? `已采用 (${version?.id || '当前版'})` : '待制作'}`);
    lines.push('');
  });

  return lines.join('\n');
}

export function exportSeriesProfile(project: ProjectState): SeriesProfile {
  return {
    id: `series-${project.id}-${Date.now()}`,
    title: project.title,
    visualStyle: project.visualStyle,
    language: project.language,
    targetDuration: project.targetDuration,
    characters: (project.scriptData?.characters || []).map((c) => ({ ...c })),
    scenes: (project.scriptData?.scenes || []).map((s) => ({ ...s })),
    exportedAt: Date.now(),
  };
}

export function importSeriesProfile(
  project: ProjectState,
  profile: SeriesProfile
): ProjectState {
  const existingChars = project.scriptData?.characters || [];
  const existingScenes = project.scriptData?.scenes || [];

  const charMap = new Map<string, Character>();
  existingChars.forEach((c) => charMap.set(String(c.id), c));
  profile.characters.forEach((c) => {
    if (!charMap.has(String(c.id))) {
      charMap.set(String(c.id), { ...c });
    }
  });

  const sceneMap = new Map<string, Scene>();
  existingScenes.forEach((s) => sceneMap.set(String(s.id), s));
  profile.scenes.forEach((s) => {
    if (!sceneMap.has(String(s.id))) {
      sceneMap.set(String(s.id), { ...s });
    }
  });

  return {
    ...project,
    visualStyle: project.visualStyle || profile.visualStyle || '',
    language: project.language || profile.language || '中文',
    seriesProfileId: profile.id,
    scriptData: {
      title: project.scriptData?.title || project.title,
      genre: project.scriptData?.genre || '',
      logline: project.scriptData?.logline || '',
      storyParagraphs: project.scriptData?.storyParagraphs || [],
      characters: Array.from(charMap.values()),
      scenes: Array.from(sceneMap.values()),
    },
  };
}
