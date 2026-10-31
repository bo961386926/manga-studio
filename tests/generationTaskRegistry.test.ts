import { describe, expect, it } from 'vitest';
import { isGenerationTaskActive, registerGenerationTask } from '../services/generationTaskRegistry';

describe('generation task registry', () => {
  it('tracks an active task until all registrations are released', () => {
    const releaseA = registerGenerationTask('task-a');
    const releaseB = registerGenerationTask('task-a');

    expect(isGenerationTaskActive('task-a')).toBe(true);
    releaseA();
    expect(isGenerationTaskActive('task-a')).toBe(true);
    releaseB();
    expect(isGenerationTaskActive('task-a')).toBe(false);
  });

  it('makes a release callback idempotent', () => {
    const release = registerGenerationTask('task-b');
    release();
    release();
    expect(isGenerationTaskActive('task-b')).toBe(false);
  });
});
