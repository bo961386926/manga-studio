import { describe, expect, it } from 'vitest';
import {
  getWorkspaceContext,
  revisionWithinScope,
  appendWorkspaceActivity,
  buildContinuityPrompt,
  getProductionChecks,
  withShotProductionContext,
  findAffectedShots,
  markScopeImpactedShots,
  clearShotReviewMark,
  getCharacterPrimaryLook,
  generateDeliverySummary,
  exportSeriesProfile,
  importSeriesProfile,
} from '../services/workspaceContext';
import type { ProjectState, Character, SeriesProfile } from '../types';

export const workspaceProject = {
  id: 'workspace', title: '雨夜', rawScript: '两人在雨中相遇', language: '中文', visualStyle: '动画', targetDuration: '60s',
  scriptData: { title: '雨夜', genre: '古风', logline: '断桥借伞与夜奔', storyParagraphs: [],
    characters: [
      {
        id: 'bai',
        name: '白蛇',
        gender: '女',
        age: '27',
        personality: '安静温婉',
        referenceImage: '/bai.png',
        primaryVariationId: 'white',
        voiceProfile: { name: '清冷女声', sampleUrl: '/voice/bai.mp3', tone: '清冷从容' },
        props: ['油纸伞', '白玉竹笛'],
        variations: [{ id: 'white', name: '湿衣战损', visualPrompt: '白衣染墨，微湿', referenceImage: '/wet.png' }],
      },
      {
        id: 'qing',
        name: '青蛇',
        gender: '女',
        age: '22',
        personality: '灵动果决',
        referenceImage: '/qing.png',
        props: ['青霜双短刀'],
        variations: [],
      },
    ],
    scenes: [{ id: 'rain', location: '屋脊', time: '夜', atmosphere: '冷雨交加', referenceImage: '/rain.png' }],
  },
  shots: [
    {
      id: 'one',
      sceneId: 'rain',
      characters: ['bai', 'qing'],
      characterVariations: { bai: 'white' },
      actionSummary: '走上屋脊',
      dialogue: '走吧',
      cameraMovement: '固定',
      keyframes: [],
      continuity: {
        staging: '白蛇在左，青蛇居右',
        propsInUse: ['油纸伞', '青霜双短刀'],
        endState: '白蛇左侧，剑已折断',
      },
    },
    {
      id: 'two',
      sceneId: 'rain',
      characters: ['bai'],
      actionSummary: '望向月亮',
      cameraMovement: '推进',
      keyframes: [],
      continuity: {
        constraints: '雨势不变，断剑不能复原',
        startState: '站在左侧',
      },
    },
  ],
  renderLogs: [],
} as unknown as ProjectState;

describe('workspace context', () => {
  it('resolves the selected object with the actual costume reference and scene', () => {
    const context = getWorkspaceContext(workspaceProject, { kind: 'shot', id: 'one' });
    expect(context?.title).toBe('镜头 1');
    expect(context?.references).toEqual(expect.arrayContaining([
      expect.objectContaining({ label: '白蛇 · 湿衣战损', url: '/wet.png' }),
      expect.objectContaining({ label: '青蛇', url: '/qing.png' }),
      expect.objectContaining({ label: '屋脊', url: '/rain.png' }),
    ]));
    expect(getWorkspaceContext(workspaceProject, { kind: 'shot', id: 'deleted' })).toBeNull();
  });

  it('rejects additions and edits outside the selected object even with valid ids', () => {
    const scope = { kind: 'shot' as const, id: 'one' };
    expect(revisionWithinScope(workspaceProject, { characters: [], scenes: [], shots: [{ id: 'one', actionSummary: '停下' }] }, scope)).toBe(true);
    expect(revisionWithinScope(workspaceProject, { characters: [], scenes: [], shots: [{ id: 'two', actionSummary: '停下' }] }, scope)).toBe(false);
    expect(revisionWithinScope(workspaceProject, { characters: [], scenes: [], shots: [{ actionSummary: '新镜头', sceneId: 'rain' }] }, scope)).toBe(false);
    expect(revisionWithinScope(workspaceProject, { characters: [{ id: 'bai', name: '变更' }], scenes: [], shots: [{ id: 'one', actionSummary: '停下' }] }, scope)).toBe(false);
    expect(revisionWithinScope(workspaceProject, { characters: [], scenes: [], shots: [] }, scope)).toBe(false);
  });

  it('keeps activity with the project and updates one result without losing prior history', () => {
    const activity = { id: 'request', instruction: '停下', scope: { kind: 'shot' as const, id: 'one' }, createdAt: 1, status: 'pending' as const, message: '正在请求' };
    const pending = appendWorkspaceActivity(workspaceProject, activity);
    const finished = appendWorkspaceActivity(pending, { ...activity, status: 'proposed', message: '待审核' });
    expect(finished.workspaceActivities).toHaveLength(1);
    expect(JSON.parse(JSON.stringify(finished)).workspaceActivities[0].status).toBe('proposed');
    expect(workspaceProject.workspaceActivities).toBeUndefined();
  });

  it('carries the previous end state and current constraints into production text', () => {
    const prompt = buildContinuityPrompt(workspaceProject, workspaceProject.shots[1]);
    expect(prompt).toContain('白蛇左侧，剑已折断');
    expect(prompt).toContain('雨势不变，断剑不能复原');
    expect(prompt).toContain('站在左侧');
  });

  it('compiles staging and props into continuity prompt when present', () => {
    const prompt = buildContinuityPrompt(workspaceProject, workspaceProject.shots[0]);
    expect(prompt).toContain('站位与构图：白蛇在左，青蛇居右');
    expect(prompt).toContain('道具状态：油纸伞、青霜双短刀');
  });

  it('reports that an empty project has no shots to deliver', () => {
    const checks = getProductionChecks({ ...workspaceProject, shots: [] });
    expect(checks).toEqual(expect.arrayContaining([expect.objectContaining({kind: 'no-shots'})]));
  });

  it('identifies missing clips and reference issues without claiming generated media is accepted', () => {
    const checks = getProductionChecks(workspaceProject);
    expect(checks.filter(c => c.kind === 'missing-video')).toHaveLength(2);
    const withVideo = { ...workspaceProject, shots: [{ ...workspaceProject.shots[0], interval: { status: 'completed', videoUrl: '/clip.mp4' } }] } as ProjectState;
    expect(getProductionChecks(withVideo).some(c => c.kind === 'missing-video')).toBe(false);
  });

  it('checks audio mix levels to avoid dialogue being drowned by loud background music', () => {
    const projectLoudBgm = {
      ...workspaceProject,
      exportSettings: { bgmVolume: 0.6, dubbingVolume: 0.9 },
    } as ProjectState;
    const checks = getProductionChecks(projectLoudBgm);
    expect(checks.some(c => c.kind === 'audio-mix' && c.message.includes('背景音乐音量偏高'))).toBe(true);
  });

  it('tracks affected shots when a character or scene changes and marks them for review', () => {
    const affected = findAffectedShots(workspaceProject, { kind: 'character', id: 'qing' });
    expect(affected).toHaveLength(1);
    expect(affected[0].shot.id).toBe('one');
    expect(affected[0].reasons[0]).toContain('青蛇');

    const marked = markScopeImpactedShots(workspaceProject, { kind: 'character', id: 'qing' }, '青蛇主定妆已更新');
    expect(marked.shots[0].mediaNeedsReview).toBe(true);
    expect(marked.shots[0].reviewNotes).toBe('青蛇主定妆已更新');
    expect(marked.shots[1].mediaNeedsReview).toBeFalsy();

    const cleared = clearShotReviewMark(marked, 'one');
    expect(cleared.shots[0].mediaNeedsReview).toBe(false);
    expect(cleared.shots[0].reviewNotes).toBeUndefined();
  });

  it('resolves primary character look correctly falling back to base image', () => {
    const charWithPrimary = workspaceProject.scriptData!.characters[0];
    const look1 = getCharacterPrimaryLook(charWithPrimary);
    expect(look1.name).toBe('湿衣战损');
    expect(look1.imageUrl).toBe('/wet.png');

    const charDefault = workspaceProject.scriptData!.characters[1];
    const look2 = getCharacterPrimaryLook(charDefault);
    expect(look2.name).toBe('青蛇 (默认)');
    expect(look2.imageUrl).toBe('/qing.png');
  });

  it('generates a clean delivery summary including shots, dialogue and continuity', () => {
    const summary = generateDeliverySummary(workspaceProject);
    expect(summary).toContain('雨夜');
    expect(summary).toContain('镜头 1');
    expect(summary).toContain('走吧');
    expect(summary).toContain('白蛇在左，青蛇居右');
  });

  it('exports and imports a series profile for cross-episode reuse', () => {
    const profile = exportSeriesProfile(workspaceProject);
    expect(profile.title).toBe('雨夜');
    expect(profile.characters).toHaveLength(2);
    expect(profile.characters[0].name).toBe('白蛇');
    expect(profile.scenes[0].location).toBe('屋脊');

    const freshProject = {
      id: 'ep2',
      title: '雨夜 第二集',
      rawScript: '',
      targetDuration: '90s',
      language: '中文',
      visualStyle: '',
      shotGenerationModel: '',
      scriptData: null,
      shots: [],
      renderLogs: [],
      stage: 'script',
    } as unknown as ProjectState;

    const imported = importSeriesProfile(freshProject, profile);
    expect(imported.scriptData?.characters).toHaveLength(2);
    expect(imported.scriptData?.characters[0].name).toBe('白蛇');
    expect(imported.scriptData?.scenes[0].location).toBe('屋脊');
    expect(imported.seriesProfileId).toBe(profile.id);
  });

  it('replaces previously compiled context rather than repeating old constraints', () => {
    const shot = workspaceProject.shots[1];
    const first = withShotProductionContext(workspaceProject, shot, '基础视频提示', 'video');
    const changed = { ...shot, dialogue: '把月亮抢回来', continuity: { constraints: '改为停雨' } };
    const next = withShotProductionContext(workspaceProject, changed, first, 'video');
    expect(next).toContain('改为停雨');
    expect(next).not.toContain('雨势不变');
    expect(next).toContain('把月亮抢回来');
    expect(next.split('基础视频提示')).toHaveLength(2);
    expect(withShotProductionContext(workspaceProject, changed, `${first}\nVisual Style: 新风格`, 'image')).toContain('Visual Style: 新风格');
    expect(withShotProductionContext(workspaceProject, changed, '基础图片提示', 'image')).not.toContain('把月亮抢回来');
  });
});
