import { describe, expect, it } from 'vitest';
import { createPlanSnapshot } from '../services/agentPlan';
import { applyRevision, canStoreRevision, parseRevision, previewRevision } from '../services/agentRevision';
import type { AgentPlan, AgentRevisionProposal, ProjectState, ShotVersion } from '../types';

const keyframe = { id: 'kf-start', type: 'start' as const, visualPrompt: '旧首帧', imageUrl: '/media/old-start.png', status: 'completed' as const };
const version: ShotVersion = { id: 'v-old', kind: 'video', url: '/media/old-video.mp4', prompt: '旧视频', model: '视频模型', interval: { id: 'interval-old', startKeyframeId: 'kf-start', endKeyframeId: '', duration: 5, motionStrength: 3, videoUrl: '/media/old-video.mp4', status: 'completed' } };

const project = {
  id: 'p1',
  title: '山谷故事',
  createdAt: 1,
  lastModified: 1,
  stage: 'director',
  rawScript: '主角在山谷中寻找回家的路。',
  targetDuration: '60秒',
  language: '中文',
  visualStyle: '动画',
  shotGenerationModel: 'chat',
  scriptData: {
    title: '山谷故事',
    genre: '奇幻',
    logline: '主角回家',
    characters: [{ id: 'char-1', name: '小明', gender: '男', age: '20', personality: '勇敢', referenceImage: '/media/char.png', variations: [] }],
    scenes: [{ id: 'scene-1', location: '山谷', time: '晨', atmosphere: '安静', referenceImage: '/media/scene.png' }],
    storyParagraphs: [],
  },
  shots: [{
    id: 'shot-1',
    sceneId: 'scene-1',
    actionSummary: '走入山谷',
    dialogue: '到了',
    cameraMovement: '固定',
    characters: ['char-1'],
    keyframes: [keyframe],
    interval: { id: 'interval-1', startKeyframeId: 'kf-start', endKeyframeId: '', duration: 5, motionStrength: 3, videoUrl: '/media/old-video.mp4', videoPrompt: '旧视频', status: 'completed' as const },
    versions: [version],
  }],
  isParsingScript: false,
  renderLogs: [],
} as ProjectState;

const plan: AgentPlan = { id: 'plan-a', projectId: 'p1', sourceSnapshot: createPlanSnapshot(project), status: 'approved', summary: '修改第二幕', steps: [], createdAt: 0 };
const approved = { ...project, agentPlan: plan };
const proposal = (draft: Partial<AgentRevisionProposal> = {}): AgentRevisionProposal => ({
  planId: 'plan-a',
  projectId: 'p1',
  sourceSnapshot: plan.sourceSnapshot,
  model: '文字模型',
  createdAt: 1,
  characters: [],
  scenes: [],
  shots: [],
  ...draft,
});

describe('incremental project revision', () => {
  it('validates existing references and merged indexes before applying', () => {
    expect(() => parseRevision(JSON.stringify({ characters: [{ id: 'missing', name: '甲' }] }), project)).toThrow('不存在的角色');
    expect(() => parseRevision(JSON.stringify({ scenes: [{ location: '山顶' }], shots: [{ sceneIndex: 2, actionSummary: '登顶' }] }), project)).toThrow('场景序号超出范围');
    expect(() => parseRevision(JSON.stringify({ shots: [{ id: 'missing', actionSummary: '修改' }] }), project)).toThrow('不存在的镜头');
    expect(() => parseRevision('{}', project)).toThrow('模型没有返回任何修改');
    const parsed = parseRevision(JSON.stringify({ characters: [{ name: '小红' }], scenes: [{ location: '山顶' }], shots: [{ sceneIndex: 1, characterIndexes: [1], actionSummary: '登顶' }] }), project);
    expect(parsed.characters[0].name).toBe('小红');
    expect(parsed.shots[0].sceneIndex).toBe(1);
  });

  it('merges updates without dropping existing media, versions or unmentioned fields', () => {
    const result = previewRevision(approved, proposal({
      characters: [{ id: 'char-1', name: '小明', personality: '冷静' }],
      scenes: [{ location: '山顶', time: '夜', atmosphere: '紧张' }],
      shots: [
        { id: 'shot-1', sceneId: 'scene-1', actionSummary: '走入山谷并停下', cameraMovement: '推进' },
        { sceneIndex: 1, characterIndexes: [0], actionSummary: '登上山顶', cameraMovement: '拉远' },
      ],
    }));
    expect(result).not.toBeNull();
    const merged = result!.project;
    expect(result!.changes).toEqual(['更新角色「小明」', '新增场景「山顶」', '更新镜头 1', '新增镜头「登上山顶」']);
    expect(merged.scriptData?.characters[0]).toMatchObject({ id: 'char-1', name: '小明', personality: '冷静', referenceImage: '/media/char.png', variations: [] });
    expect(merged.shots[0]).toMatchObject({ id: 'shot-1', actionSummary: '走入山谷并停下', cameraMovement: '推进', sceneId: 'scene-1', characters: ['char-1'] });
    expect(merged.shots[0].keyframes).toEqual([keyframe]);
    expect(merged.shots[0].interval?.videoUrl).toBe('/media/old-video.mp4');
    expect(merged.shots[0].versions).toEqual([version]);
    expect(merged.shots[1].sceneId).toBe(merged.scriptData?.scenes[1].id);
    expect(merged.shots[1].characters).toEqual(['char-1']);
    expect(merged.agentRevision).toBeUndefined();
    expect(project.scriptData?.characters[0].personality).toBe('勇敢');
  });

  it('applies only to the unchanged project with the confirmed plan', () => {
    const change = proposal({ shots: [{ id: 'shot-1', actionSummary: '走入山谷并停下' }] });
    expect(canStoreRevision(approved, change, 'plan-a')).toBe(true);
    expect(applyRevision({ ...approved, rawScript: '改过的剧本' }, change)).toBeNull();
    expect(applyRevision({ ...approved, agentPlan: { ...plan, status: 'proposed' } }, change)).toBeNull();
    expect(applyRevision({ ...approved, agentPlan: { ...plan, id: 'plan-b' } }, change)).toBeNull();
    expect(applyRevision(approved, { ...change, sourceSnapshot: 'other' })).toBeNull();
    expect(applyRevision(approved, change)?.shots[0].actionSummary).toBe('走入山谷并停下');
  });

  it('does not create a candidate when nothing actually changes', () => {
    expect(previewRevision(approved, proposal({
      characters: [{ id: 'char-1', name: '小明', gender: '男', age: '20', personality: '勇敢' }],
      shots: [{ id: 'shot-1', sceneId: 'scene-1', actionSummary: '走入山谷', cameraMovement: '固定' }],
    }))).toBeNull();
  });

  it('applies a scoped revision without a plan and shows exact field changes', () => {
    const scoped = proposal({ planId: undefined, scope: { kind: 'shot', id: 'shot-1' }, shots: [{ id: 'shot-1', actionSummary: '停下并望向月亮' }] });
    const preview = previewRevision(project, scoped);
    expect(preview?.details).toEqual([{ label: '镜头 1 · 动作', before: '走入山谷', after: '停下并望向月亮' }]);
    expect(preview?.project.shots[0].interval?.videoUrl).toBe(project.shots[0].interval?.videoUrl);
    expect(preview?.project.shots[0].interval?.videoPrompt).toBeUndefined();
    expect(preview?.project.shots[0].keyframes[0].visualPrompt).toBe('停下并望向月亮');
    expect(preview?.project.shots[0].versions).toEqual(expect.arrayContaining(project.shots[0].versions!));
    expect(preview?.project.shots[0].mediaNeedsReview).toBe(true);
    expect(applyRevision({ ...project, rawScript: '更新' }, scoped)).toBeNull();
    expect(applyRevision(project, { ...scoped, characters: [{ id: 'char-1', name: '被越界修改' }] })).toBeNull();
  });

  it('allows a scoped candidate to remove dialogue without changing other fields', () => {
    const parsed = parseRevision(JSON.stringify({ shots: [{ id: 'shot-1', actionSummary: '走入山谷', dialogue: '' }] }), project);
    const result = applyRevision(project, proposal({ ...parsed, planId: undefined, scope: { kind: 'shot', id: 'shot-1' } }));
    expect(result?.shots[0].dialogue).toBe('');
    expect(result?.shots[0].cameraMovement).toBe('固定');
  });

  it('marks only shots depending on an edited asset for review without replacing their media', () => {
    const selected = { ...project, shots: [...project.shots, { ...project.shots[0], id: 'unrelated', characters: [] }] };
    const scoped = proposal({ planId: undefined, sourceSnapshot: createPlanSnapshot(selected), scope: { kind: 'character', id: 'char-1' }, characters: [{ id: 'char-1', name: '小明', personality: '更加冷静' }] });
    const result = applyRevision(selected, scoped);
    expect(result?.shots[0].mediaNeedsReview).toBe(true);
    expect(result?.shots[0].interval).toBe(selected.shots[0].interval);
    expect(result?.shots[1]).toBe(selected.shots[1]);
  });

  it('parses, diffs, and applies V2 character props/voiceProfile and shot continuity/shotSize', () => {
    const parsed = parseRevision(JSON.stringify({
      characters: [{
        id: 'char-1',
        props: ['青铜古剑', '玉佩'],
        voiceProfile: { name: '清朗少年音', tone: '坚定沉稳' },
      }],
      shots: [{
        id: 'shot-1',
        shotSize: '特写 Close-up',
        continuity: {
          constraints: '冷蓝月光侧逆光，保持180度轴线左侧',
          staging: '立于山谷崖边',
          propsInUse: ['青铜古剑'],
        },
      }],
    }), approved);
    const preview = previewRevision(approved, proposal(parsed));
    expect(preview).not.toBeNull();
    expect(preview?.details.map(d => d.label)).toEqual(expect.arrayContaining([
      '小明 · 专属道具',
      '小明 · 音色设定',
      '镜头 1 · 景别',
      '镜头 1 · 连戏状态',
    ]));
    expect(preview?.project.scriptData?.characters[0].props).toEqual(['青铜古剑', '玉佩']);
    expect(preview?.project.scriptData?.characters[0].voiceProfile).toMatchObject({ name: '清朗少年音', tone: '坚定沉稳' });
    expect(preview?.project.shots[0].shotSize).toBe('特写 Close-up');
    expect(preview?.project.shots[0].continuity?.constraints).toBe('冷蓝月光侧逆光，保持180度轴线左侧');
    expect(preview?.project.shots[0].continuity?.propsInUse).toEqual(['青铜古剑']);
  });
});
