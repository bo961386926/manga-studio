import { describe, it, expect } from 'vitest';
import { BUILTIN_DIRECTOR_SKILLS, getDirectorSkillById, evaluateDialogueDurationConflict, buildDirectorSkillPromptBlock } from '../services/directorSkills';
import { withShotProductionContext } from '../services/workspaceContext';
import type { ProjectState, Shot } from '../types';

describe('directorSkills 核心引擎与上下文注入', () => {
  it('正确加载内置 20 位顶尖名导 Skills (10 国内 + 10 国外)', () => {
    expect(BUILTIN_DIRECTOR_SKILLS.length).toBe(20);
    const domestic = BUILTIN_DIRECTOR_SKILLS.filter(s => s.region === 'domestic');
    const international = BUILTIN_DIRECTOR_SKILLS.filter(s => s.region === 'international');
    expect(domestic.length).toBe(10);
    expect(international.length).toBe(10);

    // 抽检名导
    const zhang = getDirectorSkillById('zhang-yimou-color-ritual');
    expect(zhang.directorName).toBe('张艺谋');
    expect(zhang.playbooks.aestheticsMd).toContain('大风国色');

    const nolan = getDirectorSkillById('christopher-nolan-imax-time');
    expect(nolan.directorName).toContain('Christopher Nolan');
    expect(nolan.summary).toContain('IMAX');
  });

  it('对白—时长预检器能根据导演单镜节奏正确预警冲突', () => {
    const mockProject: ProjectState = {
      id: 'proj-1',
      title: '测试项目',
      createdAt: Date.now(),
      lastModified: Date.now(),
      stage: 'script',
      rawScript: '白素贞说：“山青水碧，这红尘世间若是没有你，便如寒潭死水一般，我情愿在这断桥再等五百年，纵然雷峰塔倾覆，也绝不悔当初一见。”小青回答：“姐姐，你若执意留恋这人间，我便舍了这千年道行，陪你战到九重天阙！哪怕粉身碎骨，魂飞魄散，我也绝不退缩半步！”白素贞叹息：“痴儿，你又何苦如此。”',
      targetDuration: '30s',
      language: '中文',
      visualStyle: 'live-action',
      shotGenerationModel: 'chat-model',
      scriptData: null,
      shots: [],
      isParsingScript: false,
      renderLogs: []
    };

    // 30s 塞入长台词，贾樟柯长镜头风格 (avgShotSeconds = 8) 预检应该冲突
    const check = evaluateDialogueDurationConflict(mockProject, 'jia-zhangke-town-realism');
    expect(check.hasConflict).toBe(true);
    expect(check.recommendedTotalSeconds).toBeGreaterThan(30);
    expect(check.suggestionMessage).toContain('原定 30s 易导致台词仓促');

    // 不显式传 skillId 时，应自动读取 project.directorSkillId，且兼容短别名 'zhang-yimou'
    const checkFromProjectField = evaluateDialogueDurationConflict({
      ...mockProject,
      directorSkillId: 'jia-zhangke-town-realism',
    });
    expect(checkFromProjectField.hasConflict).toBe(true);
    expect(getDirectorSkillById('zhang-yimou').id).toBe('zhang-yimou-color-ritual');
  });

  it('withShotProductionContext 能够正确编译并注入挂载的导演 Skill 上下文', () => {
    const mockShot: Shot = {
      id: 'shot-1',
      sceneId: 'sc-1',
      actionSummary: '暴雨夜窗前对峙',
      cameraMovement: '缓慢横移',
      characters: ['char-1'],
      keyframes: [],
      continuity: {
        staging: '白蛇站在左侧，青蛇立于右侧',
        propsInUse: ['断剑']
      }
    };

    const mockProject: ProjectState = {
      id: 'proj-2',
      title: '青蛇',
      createdAt: Date.now(),
      lastModified: Date.now(),
      stage: 'director',
      directorSkillId: 'wong-kar-wai-neon-memory',
      rawScript: '',
      targetDuration: '60s',
      language: '中文',
      visualStyle: 'live-action',
      shotGenerationModel: 'chat-model',
      scriptData: null,
      shots: [mockShot],
      isParsingScript: false,
      renderLogs: []
    };

    const compiled = withShotProductionContext(mockProject, mockShot, '两名女子在雨中对视', 'video');
    expect(compiled).toContain('<!-- manga-production-context -->');
    expect(compiled).toContain('王家卫');
    expect(compiled).toContain('抽帧慢门');
    expect(compiled).toContain('站位与构图：白蛇站在左侧，青蛇立于右侧');
  });
});
