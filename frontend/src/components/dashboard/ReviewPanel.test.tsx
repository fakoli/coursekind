import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import { progressApi } from '../../api/progress';
import { Dashboard } from '../../pages/Dashboard';
import { Workspaces } from '../../pages/Workspaces';
import type { DueReview, NextUpResponse } from '../../types';

vi.mock('../../api/weekly', async (original) => ({
  ...(await original<typeof import('../../api/weekly')>()),
  listChecks: async () => [],
}));
vi.mock('../common/AuthContext', () => ({
  useAuthContext: () => ({ user: { id: 'learner', name: 'Learner' } }),
}));
vi.mock('../../hooks/useWorkspaces', () => ({
  useWorkspaces: () => ({ data: [] }),
  useCreateWorkspace: () => ({ isPending: false }),
}));

const question: DueReview = {
  id: 'one',
  course_id: 'c1',
  module_id: 'm1',
  course_title: 'JavaScript',
  module_title: 'Array methods',
  prompt: 'How would you keep only paid orders?',
  answer: 'Apply filter to the orders.',
  explanation: 'The predicate selects orders.',
  alternate: true,
  due_at: '2026-12-10T09:00:00Z',
};
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

function setup(cached?: NextUpResponse) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 300000 } } });
  if (cached) {
    client.setQueryData(['progress', 'dashboard'], {});
    client.setQueryData(['progress', 'next-up', 3], cached);
  }
  vi.spyOn(progressApi, 'getDashboardStats').mockResolvedValue(
    {} as Awaited<ReturnType<typeof progressApi.getDashboardStats>>,
  );
  vi.spyOn(progressApi, 'getRecentActivity').mockResolvedValue({ activities: [], total: 0 });
  const next = vi.spyOn(progressApi, 'getNextUp').mockResolvedValue({ items: [], review: null });
  const submit = vi
    .spyOn(progressApi, 'updateModuleProgress')
    .mockResolvedValue({} as Awaited<ReturnType<typeof progressApi.updateModuleProgress>>);
  if (!cached) next.mockResolvedValueOnce({ items: [], review: question });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { client, next, submit };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('offers an existing course before asking for a generated plan', () => {
  render(
    <MemoryRouter>
      <Workspaces />
    </MemoryRouter>,
  );
  expect(screen.getByRole('link', { name: 'Browse existing courses' })).toHaveAttribute(
    'href',
    '/courses?tab=discover',
  );
});

it('keeps self-assessment separate from course completion and never sends scratch text', async () => {
  const { submit } = setup();
  expect(await screen.findByText(question.prompt)).toBeVisible();
  expect(screen.getByText(/No unfinished courses/)).toBeVisible();
  expect(screen.queryByText(question.answer)).toBeNull();
  const box = screen.getByRole('textbox', { name: 'Your answer from memory' });
  fireEvent.change(box, { target: { value: 'private draft' } });
  click('Show answer');
  expect(screen.getByRole('group', { name: 'Compare answers' })).toHaveFocus();
  expect(screen.getByText(question.answer)).toBeVisible();
  expect(screen.getByText('private draft')).toBeVisible();
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(submit).not.toHaveBeenCalled();
  click('I remembered');
  await waitFor(() =>
    expect(submit).toHaveBeenCalledWith('c1', 'm1', {
      event_id: expect.any(String),
      action: 'recall',
      review_id: 'one',
      attempted_before_reveal: true,
      recall_outcome: 'remembered',
    }),
  );
  await waitFor(() => expect(screen.queryByText(question.prompt)).toBeNull());
  expect(screen.getByRole('status')).toHaveFocus();
});

it('allows a reveal without a draft and retries the original decision exactly once', async () => {
  const { submit } = setup();
  submit.mockRejectedValueOnce(new Error('offline'));
  await screen.findByText(question.prompt);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '  ' } });
  click('Show answer');
  expect(screen.queryByRole('button', { name: 'I remembered' })).toBeNull();
  click('Practice again');
  expect(await screen.findByRole('alert')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Retry save' })).toHaveFocus();
  expect(screen.getByText(question.answer)).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Practice again' })).toBeNull();
  click('Retry save');
  await screen.findByText(/tomorrow/i, { selector: '[role=status]' });
  expect(submit).toHaveBeenCalledTimes(2);
  expect(submit.mock.calls[0]).toEqual(submit.mock.calls[1]);
  expect(submit.mock.calls[0][2]).toMatchObject({ attempted_before_reveal: false, recall_outcome: 'again' });
});

it('saves only the first selection when two buttons are clicked during a pending save', async () => {
  const { submit } = setup();
  await screen.findByText(question.prompt);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'filter' } });
  click('Show answer');
  click('Practice again');
  click('I remembered');
  await screen.findByText(/tomorrow/i, { selector: '[role=status]' });
  expect(submit).toHaveBeenCalledOnce();
  expect(submit.mock.calls[0][2]).toMatchObject({ attempted_before_reveal: true, recall_outcome: 'again' });
});

it('discards the previous answer and draft when another question replaces it', async () => {
  const { client } = setup();
  await screen.findByText(question.prompt);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'saved only on screen' } });
  click('Show answer');
  client.setQueryData(['progress', 'next-up', 3], {
    items: [],
    review: { ...question, id: 'two', prompt: 'Next question' },
  });
  await screen.findByText('Next question');
  expect(screen.getByRole('textbox')).toHaveValue('');
  expect(screen.queryByText(question.answer)).toBeNull();
});

it('hides stale content when access is lost during submission', async () => {
  const { submit, next } = setup();
  submit.mockRejectedValueOnce(new ApiError('missing', 404));
  await screen.findByText(question.prompt);
  click('Show answer');
  click('Practice again');
  await screen.findByText(/no longer available/i);
  expect(screen.queryByText(question.answer)).toBeNull();
  expect(screen.queryByText(question.module_title)).toBeNull();
  expect(next).toHaveBeenCalledTimes(2);
});

it('rechecks a cached review before displaying private material on return', async () => {
  const { next } = setup({
    items: [
      {
        course_id: 'revoked',
        course_title: 'No longer permitted',
        item_type: 'course',
        reason: 'Last session',
        path_id: null,
        path_title: null,
        module_id: null,
        module_title: null,
      },
    ],
    review: question,
  });
  expect(screen.queryByText(question.prompt)).toBeNull();
  expect(screen.queryByText('No longer permitted')).toBeNull();
  await screen.findByText(/No unfinished courses/);
  expect(next).toHaveBeenCalledOnce();
  expect(screen.queryByRole('region', { name: 'Review from memory' })).toBeNull();
});
