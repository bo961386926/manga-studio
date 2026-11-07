import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch, getConfig, removeConfig, setConfig } from '../services/storageService';

const jsonResponse = (value: unknown, status = 200) => new Response(JSON.stringify(value), {
  status,
  headers: { 'Content-Type': 'application/json' },
});

describe('model config uses authenticated user settings', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ ok: true })));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads registry data from the current user settings endpoint', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ models: ['model-a'] }));

    await expect(getConfig('manga_studio_model_registry')).resolves.toBe('{"models":["model-a"]}');
    expect(fetch).toHaveBeenCalledWith('/api/user/settings/manga_studio_model_registry', expect.any(Object));
  });

  it('saves and removes settings through authenticated user routes', async () => {
    await setConfig('manga_studio_model_registry', '{"models":["model-a"]}');
    expect(fetch).toHaveBeenCalledWith('/api/user/settings/manga_studio_model_registry', expect.objectContaining({
      method: 'PUT',
      body: '{"value":{"models":["model-a"]}}',
    }));

    await removeConfig('manga_studio_model_registry');
    expect(fetch).toHaveBeenCalledWith('/api/user/settings/manga_studio_model_registry', expect.objectContaining({ method: 'DELETE' }));
    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).not.toContain('/api/config/manga_studio_model_registry');
  });

  it('never falls back to an unscoped cached model registry when a user has no setting', async () => {
    const local = { getItem: vi.fn(() => '{"secret":"other-user"}'), setItem: vi.fn(), removeItem: vi.fn() };
    vi.stubGlobal('window', { localStorage: local });
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ error: 'Setting not found' }, 404));
    await expect(getConfig('manga_studio_model_registry')).resolves.toBeNull();
    expect(local.getItem).not.toHaveBeenCalled();
  });

  it('does not hide a server failure behind a cached registry', async () => {
    const local = { getItem: vi.fn(() => 'other-user'), setItem: vi.fn(), removeItem: vi.fn() };
    vi.stubGlobal('window', { localStorage: local });
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ error: 'unavailable' }, 503));
    await expect(getConfig('manga_studio_model_registry')).rejects.toMatchObject({status:503});
    expect(local.getItem).not.toHaveBeenCalled();
  });

  it('does not cache model credentials in browser storage', async () => {
    const local = { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() };
    vi.stubGlobal('window', { localStorage: local });
    await setConfig('antsk_api_key', 'test-only-value');
    expect(local.setItem).not.toHaveBeenCalled();
  });

  it('keeps the server error code for actionable UI messages', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ error: '今天已经签到过了', code: 'ALREADY_CHECKED_IN' }, 409));

    await expect(apiFetch('/credits/checkin', { method: 'POST' })).rejects.toMatchObject({
      message: '今天已经签到过了',
      code: 'ALREADY_CHECKED_IN',
      status: 409,
    });
  });
});
