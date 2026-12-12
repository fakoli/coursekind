import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { installJourneyApi, makeModule, renderJourney } from '../test/journeyApi';
import { CourseDetail } from './CourseDetail';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function setupProgress(response: () => Promise<Response>) {
  installJourneyApi([makeModule('m1', 0), makeModule('m2', 1)]);
  const fallback = globalThis.fetch;
  vi.stubGlobal('fetch', (input: string, init?: RequestInit) =>
    input.endsWith('/progress/courses/c1') ? response() : fallback(input, init));
}

const halfway = {
  total_modules: 2, completed_modules: 1, completion_percentage: 50, average_quiz_score: null,
  modules: [{ module_id: 'm1', status: 'completed' }, { module_id: 'm2', status: 'not_started' }],
};

it('waits for invalidated progress before offering the next lesson', async () => {
  let release!: (response: Response) => void;
  const pending = new Promise<Response>(resolve => { release = resolve; });
  let refreshing = false;
  setupProgress(async () => refreshing ? pending : Response.json({ completion_percentage: 0, modules: [] }));
  const client = renderJourney(<CourseDetail />, '/courses/c1', '/courses/:courseId');
  const start = await screen.findByRole('link', { name: 'Start learning' });
  expect(start).toHaveAttribute('href', '/courses/c1/modules/m1');
  refreshing = true;
  void client.invalidateQueries({ queryKey: ['progress'] });
  await waitFor(() => expect(start).not.toBeInTheDocument());
  release(Response.json(halfway));
  expect(await screen.findByRole('link', { name: 'Continue learning' }))
    .toHaveAttribute('href', '/courses/c1/modules/m2');
});

it('offers a retry instead of directing a returning learner to the first lesson on error', async () => {
  let failed = true;
  setupProgress(async () => failed ? Response.json({ detail: 'Unavailable' }, { status: 503 }) : Response.json(halfway));
  renderJourney(<CourseDetail />, '/courses/c1', '/courses/:courseId');
  const retry = await screen.findByRole('button', { name: 'Retry progress' });
  expect(screen.queryByRole('link', { name: 'Start learning' })).not.toBeInTheDocument();
  failed = false;
  fireEvent.click(retry);
  expect(await screen.findByRole('link', { name: 'Continue learning' }))
    .toHaveAttribute('href', '/courses/c1/modules/m2');
});
