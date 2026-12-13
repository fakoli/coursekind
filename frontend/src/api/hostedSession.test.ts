import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  document.head.querySelector('meta[name="coursekind-session"]')?.remove();
  vi.resetModules();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('rejects gateway redirects and invalidates the tab when an upload loses its binding', async () => {
  const meta = document.createElement('meta');
  meta.name = 'coursekind-session';
  meta.content = 'bound';
  document.head.append(meta);
  const { verifyHostedResponse } = await import('./client');
  const { uploadImage } = await import('./uploads');
  const expired = vi.fn();
  window.addEventListener('connect-expired', expired);
  try {
    expect(() => verifyHostedResponse({ type: 'opaqueredirect' } as Response)).toThrow(/session changed/);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 401 })));
    await expect(uploadImage('course', new File(['image'], 'a.png'))).rejects.toThrow(/session changed/);
    expect(expired).toHaveBeenCalledTimes(2);
  } finally {
    window.removeEventListener('connect-expired', expired);
  }
});

it('lets the latest focus check decide whether to clear a private draft', async () => {
  const meta = document.createElement('meta');
  meta.name = 'coursekind-session';
  meta.content = 'bound';
  document.head.append(meta);
  const expiry = document.createElement('meta');
  expiry.name = 'coursekind-expiry';
  expiry.content = String(Math.floor(Date.now() / 1000) + 3600);
  document.head.append(expiry);
  const { act, renderHook, waitFor } = await import('@testing-library/react/pure');
  const { useAuth } = await import('../hooks/useAuth');
  let deny!: (response: Response) => void;
  const slow = new Promise<Response>(resolve => { deny = resolve; });
  const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(Response.json({ id: 'one' })));
  vi.stubGlobal('fetch', fetchMock);
  const hook = renderHook(() => useAuth());
  try {
    await waitFor(() => expect(hook.result.current.isAuthenticated).toBe(true));
    fetchMock.mockReturnValueOnce(slow);
    const stale = hook.result.current.checkAuth();
    await act(() => hook.result.current.checkAuth());
    await act(async () => {
      deny(new Response(null, { status: 401 }));
      await stale;
    });
    expect(hook.result.current.isAuthenticated).toBe(true);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }));
    await act(() => hook.result.current.checkAuth());
    expect(hook.result.current.isAuthenticated).toBe(false);
    fetchMock.mockClear();
    await act(() => hook.result.current.checkAuth());
    expect(fetchMock).not.toHaveBeenCalled();
    expect(hook.result.current.isAuthenticated).toBe(false);
  } finally {
    hook.unmount();
    expiry.remove();
  }
});
