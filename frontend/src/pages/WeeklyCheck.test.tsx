import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { installJourneyApi, renderJourney } from '../test/journeyApi';
import { WeeklyCheck } from './WeeklyCheck';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('keeps the first draft on failure, requires an explicit help choice and clears it before recall', async () => {
  installJourneyApi();
  const original = globalThis.fetch;
  const calls: unknown[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (!url.endsWith('/weekly/c1/m1')) return original(url, init);
    const check = { id: 'week', stage: 'transfer', prompt: 'Solve a new problem.' };
    if (!init?.body) return Response.json(check);
    calls.push(JSON.parse(String(init.body)));
    if (calls.length === 1) return Response.json({ detail: 'Connection lost' }, { status: 503 });
    return Response.json({ ...check, stage: 'recall', prompt: 'Explain the rule.' });
  });
  renderJourney(<WeeklyCheck />, '/weekly/c1/m1', '/weekly/:courseId/:moduleId');
  const answer = await screen.findByLabelText('Your solution');
  fireEvent.change(answer, { target: { value: 'An independent solution' } });
  expect(screen.getByText('Lock solution')).toBeDisabled();
  fireEvent.click(screen.getByLabelText('I worked independently'));
  fireEvent.click(screen.getByText('Lock solution'));
  await screen.findByRole('alert');
  expect(answer).toHaveValue('An independent solution');
  fireEvent.click(screen.getByText('Lock solution'));
  expect(await screen.findByLabelText('Your explanation')).toHaveValue('');
  expect(screen.getByText('Lock explanation')).toBeDisabled();
  expect(calls[0]).toEqual(calls[1]);
  expect(calls[0]).toMatchObject({ action: 'transfer', assisted: false });
});
