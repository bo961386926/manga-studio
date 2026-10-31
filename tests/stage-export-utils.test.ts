import { describe, expect, it } from 'vitest';
import { collectRenderLogs } from '../components/StageExport/utils';
import type { RenderLog } from '../types';

describe('collectRenderLogs', () => {
  it('sorts displayed logs without mutating the project log order', () => {
    const older = { timestamp: 10, status: 'success' } as RenderLog;
    const newer = { timestamp: 20, status: 'failed' } as RenderLog;
    const original = [older, newer];
    const project = { renderLogs: original } as any;

    const displayed = collectRenderLogs(project);

    expect(displayed).toEqual([newer, older]);
    expect(project.renderLogs).toBe(original);
    expect(project.renderLogs).toEqual([older, newer]);
  });
});
