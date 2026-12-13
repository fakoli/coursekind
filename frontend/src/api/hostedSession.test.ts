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
