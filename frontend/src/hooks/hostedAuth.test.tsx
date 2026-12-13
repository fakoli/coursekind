import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../components/common/AuthProvider';
import { authApi } from '../api/auth';
import { ApiError, verifyHostedResponse } from '../api/client';

vi.mock('../api/client', async importOriginal => ({
  ...await importOriginal<typeof import('../api/client')>(),
  connected: 'test-session',
}));

afterEach(() => {
  document.head.querySelector('meta[name="coursekind-expiry"]')?.remove();
  vi.restoreAllMocks();
});

it('hides drafts on a temporary outage, restores the same session and clears on denial', async () => {
  const meta = document.createElement('meta');
  meta.name = 'coursekind-expiry';
  meta.content = String(Math.floor(Date.now() / 1000) + 3600);
  document.head.append(meta);
  const user = { id: 'learner' } as Awaited<ReturnType<typeof authApi.me>>;
  const me = vi.spyOn(authApi, 'me').mockResolvedValue(user);
  render(<QueryClientProvider client={new QueryClient()}>
    <AuthProvider><textarea aria-label="Draft" /></AuthProvider>
  </QueryClientProvider>);
  const draft = await screen.findByLabelText('Draft');
  fireEvent.change(draft, { target: { value: 'an explanation' } });
  me.mockRejectedValueOnce(new ApiError('temporary', 503));
  fireEvent.focus(window);
  await waitFor(() => expect(draft).not.toBeVisible());
  fireEvent.click(screen.getByText('Retry session'));
  await waitFor(() => expect(draft).toBeVisible());
  expect(draft).toHaveValue('an explanation');
  me.mockRejectedValueOnce(new ApiError('expired', 401));
  fireEvent.focus(window);
  await waitFor(() => expect(draft).not.toBeInTheDocument());
  expect(screen.getByText('Reload session')).toBeVisible();
  me.mockClear();
  fireEvent.focus(window);
  expect(me).not.toHaveBeenCalled();
  expect(screen.getByText('Reload session')).toBeVisible();
});

it('leaves ordinary local responses alone without a session meta tag', () => {
  expect(() => verifyHostedResponse(new Response(null, {status: 401}))).not.toThrow();
});
