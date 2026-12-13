import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { api, ApiError } from '../../api/client';
import { Invitations } from './Invitations';

const email = 'sam@example.org';
const entry = {
  email, id: '123', state: 'requested', manageable: true, revoked: false, revision: 0,
  created_at: '2026-01-01T00:00:00Z', accepted_at: null,
};

function show() {
  render(<QueryClientProvider client={new QueryClient()}><Invitations /></QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('sends one email and shows a pending entry until the learner signs in', async () => {
  vi.spyOn(api, 'get').mockResolvedValueOnce([]).mockResolvedValue([entry]);
  const post = vi.spyOn(api, 'post').mockResolvedValue({});
  show();
  await screen.findByText('No invitations yet.');
  fireEvent.change(screen.getByLabelText('Learner email'), { target: { value: email } });
  fireEvent.click(screen.getByText('Send invitation'));
  await screen.findByText('Pending');
  expect(post).toHaveBeenCalledWith('/invitations', { email });
  expect(post).toHaveBeenCalledTimes(1);
});

it('confirms revocation, preserves acceptance and restores using the latest revision', async () => {
  const accepted = { ...entry, accepted_at: entry.created_at };
  vi.spyOn(api, 'get').mockResolvedValueOnce([accepted])
    .mockResolvedValueOnce([{ ...accepted, revoked: true, revision: 1 }])
    .mockResolvedValue([{ ...accepted, revision: 2 }]);
  const post = vi.spyOn(api, 'post').mockResolvedValue({});
  show();
  await screen.findByText('Accepted');
  fireEvent.click(screen.getByText('Revoke access'));
  fireEvent.click(screen.getByText('Cancel'));
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Revoke access'));
  fireEvent.click(screen.getByText('Confirm revoke'));
  await screen.findByText('Revoked');
  expect(screen.getByText(/First sign-in/)).toBeTruthy();
  expect(post).toHaveBeenCalledWith('/invitations/access', {id: entry.id, revision: 0, revoked: true});
  fireEvent.click(screen.getByText('Restore access'));
  fireEvent.click(screen.getByText('Confirm restore'));
  await screen.findByText('Accepted');
  expect(post).toHaveBeenLastCalledWith('/invitations/access', {id: entry.id, revision: 1, revoked: false});
});

it('hides the list after losing authorization and never retries a write', async () => {
  vi.spyOn(api, 'get').mockResolvedValueOnce([entry]).mockRejectedValue(new ApiError('Denied',403));
  const post = vi.spyOn(api, 'post').mockRejectedValue(new Error('connection lost'));
  show();
  fireEvent.click(await screen.findByText('Revoke access'));
  fireEvent.click(screen.getByText('Confirm revoke'));
  await waitFor(() => expect(screen.queryByText(email)).toBeNull());
  expect(screen.getByText(/Cannot load/)).toBeTruthy();
  expect(post).toHaveBeenCalledTimes(1);
});

it('checks an uncertain account without resending email', async () => {
  const row = { ...entry, state: 'uncertain', manageable: false };
  vi.spyOn(api, 'get').mockResolvedValueOnce([row])
    .mockResolvedValue([{ ...row, manageable: true, revision: 1 }]);
  const post = vi.spyOn(api, 'post').mockResolvedValue({});
  show();
  fireEvent.click(await screen.findByText('Check setup'));
  await screen.findByText('Revoke access');
  expect(post).toHaveBeenCalledWith('/invitations/verify', {id: entry.id});
  expect(post).toHaveBeenCalledTimes(1);
});
