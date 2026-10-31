import { describe, expect, it, vi } from 'vitest';
import { persistBeforeSubmit } from '../services/persistBeforeSubmit';

describe('durable submission', () => {
  it('waits for a successful write before sending the request', async () => {
    let finish!: () => void;
    const persist = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    const submit = vi.fn(async () => 'job');
    const pending = persistBeforeSubmit(persist, submit);
    expect(submit).not.toHaveBeenCalled();
    finish();
    expect(await pending).toBe('job');
    expect(submit).toHaveBeenCalledOnce();
  });

  it('never submits after the write fails', async () => {
    const submit = vi.fn();
    await expect(persistBeforeSubmit(async () => { throw new Error('save failed'); }, submit)).rejects.toThrow('save failed');
    expect(submit).not.toHaveBeenCalled();
  });
});
