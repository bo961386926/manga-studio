import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../services/gatewayModels', () => ({ getPreferredGatewayModel: vi.fn() }));
vi.mock('../services/modelGatewayClient', () => ({ invokeChat: vi.fn(), makeIdempotencyKey: vi.fn((name: string) => `${name}-key`) }));
import { getPreferredGatewayModel } from '../services/gatewayModels';
import { invokeChat } from '../services/modelGatewayClient';
import { createPlanSnapshot } from '../services/agentPlan';
import { requestProjectRevision } from '../services/agentRevision';
import type { ProjectState } from '../types';

const project = {
  id: 'p1',
  title: '故事',
  rawScript: '正文',
  shots: [{ id: 'shot-1', sceneId: 'scene-1', actionSummary: '走入山谷', cameraMovement: '固定', characters: ['char-1'], keyframes: [] }],
  scriptData: {
    title: '故事', genre: '', logline: '',
    characters: [{ id: 'char-1', name: '小明', gender: '', age: '', personality: '', variations: [] }],
    scenes: [{ id: 'scene-1', location: '山谷', time: '', atmosphere: '' }],
    storyParagraphs: [],
  },
} as ProjectState;
const plan = { id: 'plan', projectId: 'p1', sourceSnapshot: createPlanSnapshot(project), status: 'approved' as const, summary: '计划', steps: [], createdAt: 0 };
const withPlan = { ...project, agentPlan: plan };

describe('agent revision gateway', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getPreferredGatewayModel).mockResolvedValue({ id: 'model', name: '模型' } as any);
    vi.mocked(invokeChat).mockResolvedValue({
      schemaVersion: 1, kind: 'chat', responseFormat: 'json',
      content: JSON.stringify({ shots: [{ id: 'shot-1', actionSummary: '走入山谷并停下' }] }),
    });
  });

  it('includes current ids and the confirmed plan in one text request', async () => {
    const before = JSON.stringify(withPlan);
    const result = await requestProjectRevision(withPlan, '让第一个镜头停下来');
    expect(result).toMatchObject({ projectId: 'p1', planId: 'plan', model: '模型' });
    expect(result.shots[0].id).toBe('shot-1');
    expect(JSON.stringify(withPlan)).toBe(before);
    expect(invokeChat).toHaveBeenCalledTimes(1);
    const prompt = vi.mocked(invokeChat).mock.calls[0][1].prompt;
    expect(prompt).toContain('char-1');
    expect(prompt).toContain('scene-1');
    expect(prompt).toContain('shot-1');
    expect(prompt).toContain('计划');
    expect(vi.mocked(invokeChat).mock.calls[0][1].responseFormat).toBe('json');
  });

  it('refuses empty projects and unconfirmed plans before calling the model', async () => {
    await expect(requestProjectRevision({ ...withPlan, shots: [], scriptData: null }, '加一个镜头')).rejects.toThrow('剧本拆解');
    expect(invokeChat).not.toHaveBeenCalled();
    await expect(requestProjectRevision({ ...withPlan, agentPlan: { ...plan, status: 'proposed' } }, '加一个镜头')).rejects.toThrow('确认');
    expect(invokeChat).not.toHaveBeenCalled();
    vi.mocked(getPreferredGatewayModel).mockResolvedValue(null);
    await expect(requestProjectRevision(withPlan, '加一个镜头')).rejects.toThrow('文字模型');
    expect(invokeChat).not.toHaveBeenCalled();
  });
});
