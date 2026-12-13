import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { ModuleViewer } from './ModuleViewer';
import { installJourneyApi, makeModule, renderJourney } from '../test/journeyApi';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('counts the final card when flipped, avoids duplicate reviews, and saves Finish', async () => {
  const state = installJourneyApi([makeModule()]);
  renderJourney(<ModuleViewer />, '/courses/c1/modules/m1', '/courses/:courseId/modules/:moduleId');
  fireEvent.click(await screen.findByRole('button', { name: 'Flashcards (2)' }));
  fireEvent.click(screen.getByText('First question'));
  await waitFor(() => expect(state.progress.get('m1')?.reviews).toBe(1));
  fireEvent.click(screen.getByText('First answer'));
  // The last card must be reviewable without a further Next navigation.
  fireEvent.click(screen.getByRole('button', { name: 'Next flashcard' }));
  fireEvent.click(screen.getByText('Last question'));
  await waitFor(() => expect(state.progress.get('m1')?.reviews).toBe(2));
  fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
  await screen.findByText('Course saved');
  expect(state.progress.get('m1')?.completed).toBe(true);
  expect(state.progress.get('m1')?.reviews).toBe(2);
});

it('saves completion before moving to the next module', async () => {
  const state = installJourneyApi([makeModule(), makeModule('m2', 1)]);
  renderJourney(<ModuleViewer />, '/courses/c1/modules/m1', '/courses/:courseId/modules/:moduleId');
  fireEvent.click(await screen.findByRole('button', { name: 'Lesson m2' }));
  await waitFor(() => expect(state.progress.get('m1')?.completed).toBe(true));
  expect(await screen.findByRole('heading', { name: 'Lesson m2' })).toBeInTheDocument();
});

it('stays on the module and shows an error if completion cannot be saved', async () => {
  const state = installJourneyApi([makeModule()]);
  state.failCompletion = true;
  renderJourney(<ModuleViewer />, '/courses/c1/modules/m1', '/courses/:courseId/modules/:moduleId');
  fireEvent.click(await screen.findByRole('button', { name: 'Finish' }));
  expect(await screen.findByText('Could not save your progress. Please try again.')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Lesson m1' })).toBeInTheDocument();
  expect(screen.queryByText('Course saved')).not.toBeInTheDocument();
});

it('does not complete or navigate when the final card review fails', async () => {
  const state = installJourneyApi([makeModule()]);
  state.failReview = true;
  renderJourney(<ModuleViewer />, '/courses/c1/modules/m1', '/courses/:courseId/modules/:moduleId');
  fireEvent.click(await screen.findByRole('button', { name: 'Flashcards (2)' }));
  fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
  await screen.findByText('Could not save your progress. Please try again.');
  expect(state.progress.get('m1')?.completed ?? false).toBe(false);
  expect(screen.queryByText('Course saved')).not.toBeInTheDocument();
});

it('requires an explicit read and never records a passive page load', async () => {
  const state = installJourneyApi([makeModule()]);
  renderJourney(<ModuleViewer />, '/courses/c1/modules/m1', '/courses/:courseId/modules/:moduleId');
  await screen.findByRole('heading', { name: 'Lesson m1' });
  expect(state.actions).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Mark content read' }));
  await waitFor(() => expect(state.actions).toContainEqual(expect.objectContaining({ action: 'read_content', event_id: expect.any(String) })));
});

it('uses a native flashcard flip control and sends stable card identity', async () => {
  const module = makeModule();
  module.flashcards[0].id = 'card-first';
  const state = installJourneyApi([module]);
  renderJourney(<ModuleViewer />, '/courses/c1/modules/m1', '/courses/:courseId/modules/:moduleId');
  fireEvent.click(await screen.findByRole('button', { name: 'Flashcards (2)' }));
  const flip = screen.getByRole('button', { name: /Flip flashcard/ });
  expect(flip.tagName).toBe('BUTTON');
  fireEvent.click(flip);
  await waitFor(() => expect(state.actions).toContainEqual(expect.objectContaining({ action: 'review_flashcard', flashcard_id: 'card-first' })));
  expect(flip.querySelector('button')).toBeNull();
});

it('records new events when the same stable card is revisited or resumed after 30 minutes', async () => {
  const module = makeModule();
  module.flashcards[0].id = 'card-first';
  const state = installJourneyApi([module]);
  renderJourney(<ModuleViewer />, '/courses/c1/modules/m1', '/courses/:courseId/modules/:moduleId');
  fireEvent.click(await screen.findByRole('button', { name: 'Flashcards (2)' }));
  let now = Date.now();
  vi.spyOn(Date, 'now').mockImplementation(() => now);

  fireEvent.click(screen.getByRole('button', { name: 'Flip flashcard' }));
  await waitFor(() => expect(state.progress.get('m1')?.reviews).toBe(1));
  fireEvent.click(screen.getByRole('button', { name: 'Easy' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next flashcard' }));
  expect(state.actions.filter(action => action.action === 'review_flashcard')).toHaveLength(1);

  fireEvent.click(screen.getByRole('button', { name: 'Previous flashcard' }));
  fireEvent.click(screen.getByRole('button', { name: 'Flip flashcard' }));
  await waitFor(() => expect(state.progress.get('m1')?.reviews).toBe(2));
  const reviews = state.actions.filter(action => action.action === 'review_flashcard');
  expect(reviews).toHaveLength(2);
  expect(new Set(reviews.map(review => review.event_id)).size).toBe(2);
  expect(new Set(reviews.map(review => review.flashcard_id))).toEqual(new Set(['card-first']));

  fireEvent.click(screen.getByRole('button', { name: 'Flip flashcard' }));
  now += 30 * 60 * 1000 + 1;
  fireEvent.click(screen.getByRole('button', { name: 'Flip flashcard' }));
  await waitFor(() => expect(state.progress.get('m1')?.reviews).toBe(3));
  const resumedReviews = state.actions.filter(action => action.action === 'review_flashcard');
  expect(new Set(resumedReviews.map(review => review.event_id)).size).toBe(3);
  expect(new Set(resumedReviews.map(review => review.flashcard_id))).toEqual(new Set(['card-first']));
});

it('freezes the submitted quiz answers while their save is pending', async () => {
  installJourneyApi([makeModule()]);
  const journeyFetch = fetch;
  let submitted: Record<string, unknown> | undefined;
  let finishSave: ((response: Response) => void) | undefined;
  vi.stubGlobal('fetch', vi.fn((input: string, init?: RequestInit) => {
    const path = new URL(input, 'http://localhost').pathname.replace('/api/v1', '');
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path === '/progress/modules/c1/m1' && init?.method === 'POST' && body.action === 'submit_quiz') {
      submitted = body;
      return new Promise<Response>(resolve => { finishSave = resolve; });
    }
    return journeyFetch(input, init);
  }));
  renderJourney(<ModuleViewer />, '/courses/c1/modules/m1', '/courses/:courseId/modules/:moduleId');
  fireEvent.click(await screen.findByRole('button', { name: 'Quiz (1)' }));
  fireEvent.click(screen.getByRole('button', { name: '6' }));
  fireEvent.click(screen.getByRole('button', { name: 'Submit Quiz' }));
  await waitFor(() => expect(submitted).toEqual(expect.objectContaining({ quiz_score: 0, quiz_answers: { 0: 1 } })));
  expect(screen.getByRole('button', { name: '5' })).toBeDisabled();

  finishSave?.(new Response(JSON.stringify({ id: 'p1' }), { status: 200 }));
  expect(await screen.findByText('Score: 0%')).toBeInTheDocument();
  expect(submitted?.quiz_answers).toEqual({ 0: 1 });
});

it('keeps quiz feedback unsubmitted when the personal save fails', async () => {
  const state = installJourneyApi([makeModule()]);
  state.failQuiz = true;
  renderJourney(<ModuleViewer />, '/courses/c1/modules/m1', '/courses/:courseId/modules/:moduleId');
  fireEvent.click(await screen.findByRole('button', { name: 'Quiz (1)' }));
  fireEvent.click(screen.getByRole('button', { name: '5' }));
  fireEvent.click(screen.getByRole('button', { name: 'Submit Quiz' }));
  await screen.findByText('Could not save your quiz. Please try again.');
  expect(screen.getByRole('button', { name: 'Submit Quiz' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Retry Quiz' })).not.toBeInTheDocument();
  state.failQuiz = false;
  fireEvent.click(screen.getByRole('button', { name: 'Retry study save' }));
  expect(await screen.findByText('Score: 100%')).toBeInTheDocument();
  const attempts = state.actions.filter(action => action.action === 'submit_quiz');
  expect(attempts).toHaveLength(2);
  expect(new Set(attempts.map(attempt => attempt.event_id)).size).toBe(1);
  expect(attempts[0].quiz_answers).toEqual(attempts[1].quiz_answers);
});

it('persists personal practice drafts across remounts, including an empty draft and Reset', async () => {
  const module = makeModule();
  module.sandbox = { language: 'python', starter_code: 'print(5)' };
  const state = installJourneyApi([module]);
  const mount = () => renderJourney(<ModuleViewer />, '/courses/c1/modules/m1', '/courses/:courseId/modules/:moduleId');
  mount();
  fireEvent.click(await screen.findByRole('button', { name: 'Practice' }));
  fireEvent.change(await screen.findByRole('textbox', { name: 'Practice code' }), { target: { value: 'print(7)' } });
  await waitFor(() => expect(state.personal.get('m1')?.practice_code).toBe('print(7)'));
  expect(state.actions.every(a => a.action === 'save_state')).toBe(true);
  cleanup();
  mount();
  fireEvent.click(await screen.findByRole('button', { name: 'Practice' }));
  expect(await screen.findByRole('textbox', { name: 'Practice code' })).toHaveValue('print(7)');
  fireEvent.change(screen.getByRole('textbox', { name: 'Practice code' }), { target: { value: '' } });
  await waitFor(() => expect(state.personal.get('m1')?.practice_code).toBe(''));
  cleanup();
  mount();
  fireEvent.click(await screen.findByRole('button', { name: 'Practice' }));
  expect(await screen.findByRole('textbox', { name: 'Practice code' })).toHaveValue('');
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
  await waitFor(() => expect(state.personal.get('m1')?.practice_code).toBe('print(5)'));
});

it('retains generated personal questions across remounts', async () => {
  const state = installJourneyApi([makeModule()]);
  state.course.ai_enabled = true;
  const mount = () => renderJourney(<ModuleViewer />, '/courses/c1/modules/m1', '/courses/:courseId/modules/:moduleId');
  mount();
  fireEvent.click(await screen.findByRole('button', { name: 'Quiz (1)' }));
  fireEvent.click(screen.getByRole('button', { name: '5' }));
  fireEvent.click(screen.getByRole('button', { name: 'Submit Quiz' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Generate More Questions' }));
  await screen.findByText('2. Extra question?');
  await waitFor(() => expect(state.personal.get('m1')?.extra_quiz_questions).toHaveLength(1));
  expect(state.modules[0].quiz?.questions).toHaveLength(1);
  cleanup();
  mount();
  fireEvent.click(await screen.findByRole('button', { name: 'Quiz (2)' }));
  expect(await screen.findByText('2. Extra question?')).toBeInTheDocument();
});

it('opens cards-only lessons on cards and never offers empty-content credit', async () => {
  const module = makeModule(); module.content_markdown = ''; module.quiz = null;
  installJourneyApi([module]);
  renderJourney(<ModuleViewer />, '/courses/c1/modules/m1', '/courses/:courseId/modules/:moduleId');
  await screen.findByRole('heading', { name: 'Lesson m1' });
  expect(screen.queryByRole('button', { name: 'Content' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Mark content read' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Flip flashcard' })).toBeInTheDocument();
});

it('retains earlier failed encounters after a later success and retries original event IDs before Finish', async () => {
  const module = makeModule();
  module.flashcards[0].id = 'first'; module.flashcards[1].id = 'second';
  const state = installJourneyApi([module]);
  const original = fetch;
  let denyFirst = true;
  const attempts: Record<string, unknown>[] = [];
  vi.stubGlobal('fetch', (input: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (body.action === 'review_flashcard') {
      attempts.push(body);
      if (body.flashcard_id === 'first' && denyFirst) return Promise.resolve(new Response(JSON.stringify({detail:'Retry later'}), {status:503}));
    }
    return original(input, init);
  });
  renderJourney(<ModuleViewer />, '/courses/c1/modules/m1', '/courses/:courseId/modules/:moduleId');
  fireEvent.click(await screen.findByRole('button', { name: 'Flashcards (2)' }));
  fireEvent.click(screen.getByText('First question'));
  await screen.findByRole('button', {name:'Retry study save'});
  fireEvent.click(screen.getByRole('button', { name: 'Next flashcard' }));
  await waitFor(() => expect(attempts.filter(a=>a.flashcard_id === 'first')).toHaveLength(2));
  fireEvent.click(screen.getByText('Last question'));
  await waitFor(() => expect(state.progress.get('m1')?.reviews).toBe(1));
  fireEvent.click(screen.getByRole('button', {name:'Finish'}));
  await screen.findByText('Could not save your progress. Please try again.');
  expect(state.progress.get('m1')?.completed).not.toBe(true);
  denyFirst = false;
  fireEvent.click(screen.getByRole('button', {name:'Finish'}));
  await screen.findByText('Course saved');
  expect(state.progress.get('m1')?.reviews).toBe(2);
  expect(new Set(attempts.filter(a=>a.flashcard_id === 'first').map(a=>a.event_id)).size).toBe(1);
});

it('keeps multiple settled review failures until each original encounter is acknowledged', async () => {
  const module = makeModule();
  module.flashcards = [
    {id:'a',front:'Card A',back:'Answer A'}, {id:'b',front:'Card B',back:'Answer B'},
    {id:'c',front:'Card C',back:'Answer C'},
  ];
  const state = installJourneyApi([module]);
  const original = fetch;
  const failing = new Set(['a','b']);
  const requests: Record<string,unknown>[] = [];
  vi.stubGlobal('fetch', (input: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (body.action === 'review_flashcard') {
      requests.push(body);
      if (failing.has(body.flashcard_id)) return Promise.resolve(new Response(JSON.stringify({detail:'Unavailable'}),{status:503}));
    }
    return original(input,init);
  });
  renderJourney(<ModuleViewer />, '/courses/c1/modules/m1', '/courses/:courseId/modules/:moduleId');
  fireEvent.click(await screen.findByRole('button',{name:'Flashcards (3)'}));
  fireEvent.click(screen.getByText('Card A'));
  await screen.findByRole('button',{name:'Retry study save'});
  fireEvent.click(screen.getByRole('button',{name:'Next flashcard'}));
  fireEvent.click(screen.getByText('Card B'));
  await screen.findByText(/2 study action\(s\)/);
  fireEvent.click(screen.getByRole('button',{name:'Next flashcard'}));
  fireEvent.click(screen.getByText('Card C'));
  await waitFor(()=>expect(state.progress.get('m1')?.reviews).toBe(1));
  failing.delete('a');
  fireEvent.click(screen.getByRole('button',{name:'Finish'}));
  await screen.findByText('Could not save your progress. Please try again.');
  expect(state.progress.get('m1')?.reviews).toBe(2);
  expect(state.progress.get('m1')?.completed).not.toBe(true);
  failing.delete('b');
  fireEvent.click(screen.getByRole('button',{name:'Finish'}));
  await screen.findByText('Course saved');
  expect(state.progress.get('m1')?.reviews).toBe(3);
  for (const id of ['a','b']) expect(new Set(requests.filter(r=>r.flashcard_id === id).map(r=>r.event_id)).size).toBe(1);
});

it.each(['retry', 'finish'] as const)('replays a committed quiz with its original event and payload after answer edits via %s', async recovery => {
  const state = installJourneyApi([makeModule()]);
  const original = fetch;
  const attempts: Record<string, unknown>[] = [];
  const committed = new Map<string, Record<string, unknown>>();
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (body.action === 'submit_quiz') {
      attempts.push(body);
      // Model an idempotent server commit followed by a lost response.
      if (!committed.has(body.event_id)) committed.set(body.event_id, body);
      if (attempts.length === 1) return new Response(JSON.stringify({detail:'Response lost after commit'}), {status:503});
      return new Response(JSON.stringify({id:'saved-quiz'}));
    }
    return original(input, init);
  });
  renderJourney(<ModuleViewer />, '/courses/c1/modules/m1', '/courses/:courseId/modules/:moduleId');
  fireEvent.click(await screen.findByRole('button',{name:'Quiz (1)'}));
  fireEvent.click(screen.getByRole('button',{name:'6'}));
  fireEvent.click(screen.getByRole('button',{name:'Submit Quiz'}));
  await screen.findByRole('button',{name:'Retry study save'});
  fireEvent.click(screen.getByRole('button',{name:'5'}));
  fireEvent.click(screen.getByRole('button',{name:recovery === 'retry' ? 'Retry study save' : 'Finish'}));
  await waitFor(()=>expect(attempts).toHaveLength(2));
  expect(attempts[1]).toEqual(attempts[0]);
  expect(committed.size).toBe(1);
  expect(attempts[1].quiz_answers).toEqual({0:1});
  if (recovery === 'retry') {
    await waitFor(()=>expect(screen.queryByRole('button',{name:'Retry study save'})).not.toBeInTheDocument());
    // A retry acknowledges history; it must not discard the edited answer draft.
    expect(screen.getByRole('button',{name:'5'})).toHaveAttribute('aria-pressed','true');
    expect(screen.getByRole('button',{name:'Submit Quiz'})).toBeInTheDocument();
  } else {
    await screen.findByText('Course saved');
    expect(state.progress.get('m1')?.completed).toBe(true);
  }
});

it('resolves a failed quiz before accepting a newer submission and keeps the newer durable score', async () => {
  installJourneyApi([makeModule()]);
  const original = fetch;
  const attempts: Record<string, unknown>[] = [];
  let persistedScore: unknown = null;
  let persistedAttempts = 0;
  let releaseRecovery: (() => void) | undefined;
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (body.action === 'submit_quiz') {
      attempts.push(body);
      // First submission and its first recovery fail before committing.
      if (attempts.length <= 2) return new Response(JSON.stringify({detail:'Save unavailable'}),{status:503});
      if (attempts.length === 3) await new Promise<void>(resolve=>{releaseRecovery=resolve;});
      persistedScore = body.quiz_score;
      persistedAttempts++;
      return new Response(JSON.stringify({id:'saved-quiz',quiz_score:persistedScore,quiz_attempts:persistedAttempts}));
    }
    return original(input,init);
  });
  renderJourney(<ModuleViewer />, '/courses/c1/modules/m1', '/courses/:courseId/modules/:moduleId');
  fireEvent.click(await screen.findByRole('button',{name:'Quiz (1)'}));
  fireEvent.click(screen.getByRole('button',{name:'6'}));
  fireEvent.click(screen.getByRole('button',{name:'Submit Quiz'}));
  await screen.findByRole('button',{name:'Retry study save'});
  fireEvent.click(screen.getByRole('button',{name:'5'}));
  expect(screen.getByRole('button',{name:'Submit Quiz'})).toBeDisabled();
  expect(screen.getByText(/Save your previous quiz attempt/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Submit Quiz'}));
  expect(attempts).toHaveLength(1);
  fireEvent.click(screen.getByRole('button',{name:'Retry study save'}));
  await waitFor(()=>expect(attempts).toHaveLength(2));
  await waitFor(()=>expect(screen.getByRole('button',{name:'Retry study save'})).toBeEnabled());
  expect(screen.getByRole('button',{name:'Submit Quiz'})).toBeDisabled();
  expect(screen.getByRole('button',{name:'5'})).toHaveAttribute('aria-pressed','true');
  fireEvent.click(screen.getByRole('button',{name:'Retry study save'}));
  await waitFor(()=>expect(releaseRecovery).toBeDefined());
  expect(screen.getByRole('button',{name:'Submit Quiz'})).toBeDisabled();
  expect(screen.getByRole('button',{name:'Retry study save'})).toBeDisabled();
  fireEvent.click(screen.getByRole('button',{name:'Submit Quiz'}));
  fireEvent.click(screen.getByRole('button',{name:'Retry study save'}));
  expect(attempts).toHaveLength(3);
  releaseRecovery?.();
  await waitFor(()=>expect(screen.getByRole('button',{name:'Submit Quiz'})).toBeEnabled());
  expect(persistedScore).toBe(0);
  expect(persistedAttempts).toBe(1);
  expect(screen.getByRole('button',{name:'5'})).toHaveAttribute('aria-pressed','true');
  fireEvent.click(screen.getByRole('button',{name:'Submit Quiz'}));
  await screen.findByText('Score: 100%');
  expect(persistedScore).toBe(100);
  expect(persistedAttempts).toBe(2);
  expect(attempts[1]).toEqual(attempts[0]);
  expect(attempts[2]).toEqual(attempts[0]);
  expect(attempts[3].event_id).not.toBe(attempts[0].event_id);
  expect(attempts[3].quiz_answers).toEqual({0:0});
  fireEvent.click(screen.getByRole('button',{name:'Finish'}));
  await screen.findByText('Course saved');
  expect(persistedScore).toBe(100);
  expect(attempts).toHaveLength(4);
});

it('records a pre-reveal attempt without persisting the draft or reusing it on the next card', async () => {
  const state = installJourneyApi([makeModule()]);
  renderJourney(<ModuleViewer />, '/courses/c1/modules/m1', '/courses/:courseId/modules/:moduleId');
  fireEvent.click(await screen.findByRole('button', { name: 'Flashcards (2)' }));
  const input = screen.getByLabelText('Your best guess');
  fireEvent.change(input, { target: { value: 'my private scratch answer' } });
  fireEvent.click(screen.getByRole('button', { name: 'Flip flashcard' }));
  expect(screen.getByText('my private scratch answer')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Next flashcard' }));
  expect(screen.getByLabelText('Your best guess')).toHaveValue('');
  fireEvent.click(screen.getByRole('button', { name: 'Flip flashcard' }));
  await waitFor(() => expect(state.actions.filter(a => a.action === 'review_flashcard')
    .map(a => a.attempted_before_reveal)).toEqual([true, false]));
  expect(JSON.stringify(state.actions)).not.toContain('my private');
});

it('presents past answers in their original version and sends the quiz that was displayed', async () => {
  const state = installJourneyApi([makeModule()]);
  state.personal.set('m1', { quiz_history: [
    { score: 0, created_at: '2026-10-01T12:00:00Z' },
    { version: 'abc123456', score: 50, version_attempt: 1, created_at:'2026-10-02T12:00:00Z',
      items: [{ question:'Old wording', chosen:'bad', correct:'good', matched:false }] },
  ] });
  renderJourney(<ModuleViewer />, '/courses/c1/modules/m1', '/courses/:courseId/modules/:moduleId');
  fireEvent.click(await screen.findByRole('button', { name: /^Quiz/ }));
  fireEvent.click(await screen.findByText('Attempt history'));
  expect(screen.getByText(/Version unavailable/)).toBeVisible();
  expect(screen.getByText('Old wording')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: '6' }));
  fireEvent.click(screen.getByRole('button', { name: 'Submit Quiz' }));
  await waitFor(() => expect(state.actions.find(a => a.action === 'submit_quiz')?.quiz_snapshot)
    .toEqual(makeModule().quiz?.questions));
  expect(await screen.findByText(/Review tomorrow/)).toBeInTheDocument();
});

const mountLesson = (prepare?: Parameters<typeof renderJourney>[3]) =>
  renderJourney(<ModuleViewer />, '/courses/c1/modules/m1', '/courses/:courseId/modules/:moduleId', prepare);

it.each([false, true])('binds quiz answers to the displayed version across refetch (submitted=%s)', async submitted => {
  const state = installJourneyApi([makeModule()]);
  const client = mountLesson();
  fireEvent.click(await screen.findByRole('button', { name: 'Quiz (1)' }));
  fireEvent.click(screen.getByRole('button', { name: '5' }));
  if (submitted) {
    fireEvent.click(screen.getByText('Submit Quiz'));
    await screen.findByText('Score: 100%');
  }
  state.modules[0].quiz!.questions[0] = { question: 'Three plus two?', options: ['6', '5'], correct_index: 1 };
  state.modules[0].title = 'Changed module';
  await client.invalidateQueries({ queryKey: ['module', 'c1', 'm1'] });
  await screen.findByText('Changed module');
  expect(screen.getByText('1. Two plus three?')).toBeInTheDocument();
  if (submitted) {
    expect(screen.getByText('Score: 100%')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Retry Quiz'));
  } else {
    expect(screen.getByText('Submit Quiz')).toBeDisabled();
    fireEvent.click(screen.getByText('Reload the current quiz'));
  }
  await screen.findByText('1. Three plus two?');
  expect(screen.getByRole('button', { name: '5' })).toHaveAttribute('aria-pressed', 'false');
});

it.each(['direct', 'retry', 'finish'])('retires only the conflicting quiz on %s', async recovery => {
  const state = installJourneyApi([makeModule()]);
  const originalFetch = globalThis.fetch;
  let submissions = 0;
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    if (init?.body && JSON.parse(String(init.body)).action === 'submit_quiz') {
      const offline = ++submissions === 1 && recovery !== 'direct';
      return new Response(JSON.stringify({ detail: 'Changed' }), { status: offline ? 500 : 409 });
    }
    return originalFetch(input, init);
  });
  mountLesson();
  if (recovery === 'direct') {
    state.failReview = true;
    fireEvent.click(await screen.findByText('Flashcards (2)'));
    fireEvent.click(screen.getByText('First question'));
    await screen.findByText('Retry study save');
    state.failReview = false;
  }
  fireEvent.click(await screen.findByText('Quiz (1)'));
  fireEvent.click(screen.getByText('5'));
  fireEvent.click(screen.getByText('Submit Quiz'));
  if (recovery !== 'direct') {
    await screen.findByText('Retry study save');
    fireEvent.click(screen.getByText(recovery === 'retry' ? 'Retry study save' : 'Finish'));
  }
  await screen.findByText('Reload the current quiz');
  expect(screen.queryByText(/Save your previous quiz attempt/)).not.toBeInTheDocument();
  if (recovery === 'direct') {
    fireEvent.click(screen.getByText('Retry study save'));
    await waitFor(() => expect(state.progress.get('m1')?.reviews).toBe(1));
  }
  expect(screen.queryByText('Retry study save')).not.toBeInTheDocument();
  fireEvent.click(screen.getByText('Finish'));
  await screen.findByText('Course saved');
  expect(submissions).toBe(recovery === 'direct' ? 1 : 2);
});

it('withholds cached history on re-entry until permission is verified', async () => {
  installJourneyApi([makeModule()]);
  const originalFetch = globalThis.fetch;
  let deny!: () => void;
  const pending = new Promise<void>(resolve => { deny = resolve; });
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    if (String(input).endsWith('/progress/modules/c1/m1')) {
      await pending;
      return new Response('{}', { status: 403 });
    }
    return originalFetch(input, init);
  });
  mountLesson(client => {
    client.setQueryData(['module', 'c1', 'm1'], makeModule());
    client.setQueryData(['progress', 'modules', 'c1', 'm1'], { quiz_history: [{ score: 100, items: [{question:'Old key'}] }] });
  });
  await screen.findByText('Lesson m1');
  expect(screen.queryByText('Attempt history')).not.toBeInTheDocument();
  deny();
  await screen.findByText(/Could not load saved study state/);
  expect(screen.queryByText('Old key')).not.toBeInTheDocument();
});

it('reveals a solution without replaying an earlier draft over another tab', async () => {
  const lesson = makeModule();
  lesson.sandbox = { language: 'python', starter_code: '', solution_code: 'print(5)' };
  const state = installJourneyApi([lesson]);
  mountLesson();
  fireEvent.click(await screen.findByText('Practice'));
  fireEvent.change(await screen.findByLabelText('Practice code'), { target: { value: 'print(7)' } });
  await waitFor(() => expect(state.personal.get('m1')?.practice_code).toBe('print(7)'));
  state.personal.set('m1', { practice_code: 'print(8)' });
  fireEvent.click(screen.getByText('Solution'));
  await waitFor(() => expect(state.actions.at(-1)?.solution_seen).toBe(true));
  expect(state.actions.at(-1)).toEqual({ action: 'save_state', event_id: expect.any(String), solution_seen: true });
  expect(state.personal.get('m1')?.practice_code).toBe('print(8)');
});

it('keeps retry locked until both generation and the personal question save settle', async () => {
  const state = installJourneyApi([makeModule()]);
  state.course.ai_enabled = true;
  let finishGeneration!: () => void;
  let finishSave!: () => void;
  const generation = new Promise<void>(resolve => { finishGeneration = resolve; });
  const saving = new Promise<void>(resolve => { finishSave = resolve; });
  const originalFetch = globalThis.fetch;
  const saveStarted = vi.fn();
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    if (String(input).endsWith('/generate/quiz')) await generation;
    if (init?.body && JSON.parse(String(init.body)).append_quiz_questions) {
      saveStarted();
      await saving;
    }
    return originalFetch(input, init);
  });
  mountLesson();
  fireEvent.click(await screen.findByText('Quiz (1)'));
  fireEvent.click(screen.getByText('5'));
  fireEvent.click(screen.getByText('Submit Quiz'));
  const generate = await screen.findByRole('button', { name: 'Generate More Questions' });
  fireEvent.click(generate);
  const retry = screen.getByRole('button', { name: 'Retry Quiz' });
  expect(retry).toBeDisabled();
  expect(generate).toBeDisabled();
  finishGeneration();
  await waitFor(() => expect(saveStarted).toHaveBeenCalledOnce());
  expect(retry).toBeDisabled();
  expect(generate).toBeDisabled();
  expect(screen.queryByText('2. Extra question?')).not.toBeInTheDocument();
  finishSave();
  await screen.findByText('2. Extra question?');
  expect(screen.getByRole('button', { name: '5' })).toBeEnabled();
});

it('holds generated questions for retry without charging twice or publishing an unsaved quiz', async () => {
  const state = installJourneyApi([makeModule()]);
  state.course.ai_enabled = true;
  state.failPersonal = true;
  const originalFetch = globalThis.fetch;
  const generate = vi.fn();
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    if (String(input).endsWith('/generate/quiz')) generate();
    return originalFetch(input, init);
  });
  mountLesson();
  fireEvent.click(await screen.findByText('Quiz (1)'));
  fireEvent.click(screen.getByText('5'));
  fireEvent.click(screen.getByText('Submit Quiz'));
  fireEvent.click(await screen.findByText('Generate More Questions'));
  await screen.findByText('Retry study save');
  expect(screen.getByText('Score: 100%')).toBeVisible();
  expect(screen.queryByText('2. Extra question?')).not.toBeInTheDocument();
  for (const name of ['Finish', 'Retry Quiz', 'Generate More Questions']) {
    expect(screen.getByRole('button', { name })).toBeDisabled();
  }
  state.failPersonal = false;
  fireEvent.click(screen.getByText('Retry study save'));
  await screen.findByText('2. Extra question?');
  expect(screen.getByText('Finish')).toBeEnabled();
  expect(generate).toHaveBeenCalledOnce();
  const saves = state.actions.filter(a => a.append_quiz_questions);
  expect(saves).toHaveLength(2);
  expect(saves[0]).toEqual(saves[1]);
  fireEvent.click(screen.getByText('5'));
  fireEvent.click(screen.getByText('Yes'));
  fireEvent.click(screen.getByText('Submit Quiz'));
  await screen.findByText('Score: 100%');
  expect(state.actions.at(-1)?.quiz_snapshot).toHaveLength(2);
});

it('uses the server list when a lost question save is replayed after a second tab appends', async () => {
  const state = installJourneyApi([makeModule()]);
  state.course.ai_enabled = true;
  const originalFetch = globalThis.fetch;
  const first = { question: 'Extra question?', options: ['Yes', 'No'], correct_index: 0 };
  const second = { ...first, question: 'Other tab?' };
  let writes = 0;
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const data = init?.body && JSON.parse(String(init.body));
    if (data?.append_quiz_questions) {
      state.personal.set('m1', { extra_quiz_questions: [first, second] });
      if (++writes === 1) throw new Error('Response lost');
      return new Response(JSON.stringify(state.personal.get('m1')));
    }
    return originalFetch(input, init);
  });
  mountLesson();
  fireEvent.click(await screen.findByText('Quiz (1)'));
  fireEvent.click(screen.getByText('5'));
  fireEvent.click(screen.getByText('Submit Quiz'));
  fireEvent.click(await screen.findByText('Generate More Questions'));
  fireEvent.click(await screen.findByText('Retry study save'));
  await screen.findByText('3. Other tab?');
  expect(screen.getByText('2. Extra question?')).toBeVisible();
  expect(writes).toBe(2);
});
