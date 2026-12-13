import { test, expect, api, control, login, saveModule, share, openSharing } from './fixtures';
import type { Page, TestInfo } from '@playwright/test';

async function capture(page: Page, info: TestInfo, name: string) {
  await expect(page).toHaveTitle(/Coursekind/i);
  await expect(page.locator('main')).toBeVisible();
  await expect(page.locator('vite-error-overlay')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await info.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
}

test('STUDY-07 — try, correct, finish and recall a fresh example after a delay', async ({
  page,
  world,
  request,
}, info) => {
  test.setTimeout(100_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (msg) => {
    if (['warning', 'error'].includes(msg.type())) errors.push(msg.text());
  });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const lesson = `/courses/${world.course.id}/modules/${world.lessons[0].id}`;
  const title = `Choosing map or filter ${world.author.id.slice(0, 6)}`;
  const starter = 'const orders = [{id: 4, paid: false}, {id: 7, paid: true}];';
  await api(request, world.author, `/courses/${world.course.id}`, 'PUT', { title, visibility: 'public' });
  await api(request, world.author, lesson, 'PUT', {
    title: 'Select paid orders',
    content_markdown:
      '# Try an example\n\nPredict which numbers will remain before running the code.\n\n```javascript\nconsole.log([1, 2, 3].filter(n => n > 1).join(","));\n```',
    flashcards: [
      { front: 'How do you keep only matching entries?', back: 'Use filter.' },
      { front: 'How do you transform each entry?', back: 'Use map.' },
    ],
    quiz: {
      questions: [
        {
          question: 'Which operation removes unpaid orders?',
          options: ['map', 'filter'],
          correct_index: 1,
          explanation: 'Mapping produces one output per input. Filtering can remove entries.',
        },
        { question: 'Which operation transforms every item?', options: ['map', 'filter'], correct_index: 0 },
      ],
    },
    sandbox: {
      language: 'javascript',
      instructions: 'Print only the IDs of paid orders, separated by commas.',
      starter_code: starter,
      solution_code: starter + '\nconsole.log(orders.filter(o => o.paid).map(o => o.id).join(","));',
    },
  });
  await login(page, world.author);
  await page.goto(lesson + '/edit');
  await page.getByRole('button', { name: /^Quiz/ }).click();
  await page.getByText('Follow-up practice (optional)').first().click();
  await page.getByLabel('Skill to practice').first().fill('Select a subset');
  await page
    .getByLabel('Follow-up question')
    .first()
    .fill('How would you keep just the available books in a list?');
  await page.getByLabel('Answer to compare with').first().fill('Use books.filter(book => book.available).');
  await button('Sandbox').click();
  await page.getByLabel(/Expected output/).fill('7');
  await saveModule(page);

  await login(page, world.learner);
  await page.getByRole('link', { name: 'Start with a goal' }).click();
  await page.getByRole('link', { name: 'Browse existing courses' }).click();
  await page.getByLabel('Search courses').fill(title);
  await page.getByRole('link', { name: title, exact: true }).click();
  await page.getByRole('link', { name: 'Start learning' }).click();
  await expect(page).toHaveURL(lesson);
  await button('Run code').click();
  await expect(page.locator('pre').filter({ hasText: /^2,3\s*$/ })).toBeVisible();
  await button('Edit code').click();
  await page.getByRole('textbox').fill('console.log([1,2,3].filter(n => n > 2).join(","))');
  await button('Run code').click();
  await expect(page.locator('pre').filter({ hasText: /^3\s*$/ })).toBeVisible();

  await page.getByRole('button', { name: /^Flashcards/ }).click();
  await page.getByLabel('Your best guess').fill('Use a predicate');
  await button('Flip flashcard').click();
  await expect(page.getByText('Use a predicate')).toBeVisible();
  await button('Hard').click();
  await button('Next flashcard').click();
  await expect(page.getByLabel('Your best guess')).toHaveValue('');
  await button('Flip flashcard').click();
  await expect(page.getByText(/Reviewed 2 of 2/)).toBeVisible();

  await page.getByRole('button', { name: /^Quiz/ }).click();
  await button('map').first().click();
  await button('map').last().click();
  await button('Submit Quiz').click();
  await expect(page.getByText('Score: 50%', { exact: true })).toBeVisible();
  await expect(page.getByText(/Filtering can remove entries/)).toBeVisible();
  await expect(page.getByText(/Review tomorrow/)).toBeVisible();
  await page.getByText(/Filtering can remove entries/).scrollIntoViewIfNeeded();
  await capture(page, info, 'quiz-feedback');
  await button('Retry Quiz').click();
  await button('filter').first().click();
  await button('map').last().click();
  await button('Submit Quiz').click();
  await expect(page.getByText('Score: 100%', { exact: true })).toBeVisible();
  await page.getByText('Attempt history').click();
  await expect(page.getByText(/First attempt/)).toBeVisible();
  await expect(page.getByText(/Retry 1/)).toBeVisible();
  await page.getByText('Attempt history').click();

  await button('Practice').click();
  const editor = page.getByLabel('Practice code');
  await editor.fill(starter + '\nconsole.log(orders.map(o => o.id).join(","));');
  await button('Run Code').click();
  await expect(page.getByText(/output doesn’t match/)).toBeVisible();
  await page.getByText(/output doesn’t match/).scrollIntoViewIfNeeded();
  await capture(page, info, 'wrong-output');
  await editor.fill(starter + '\nconsole.log(orders.filter(o => o.paid).map(o => o.id).join(","));');
  await button('Run Code').click();
  await expect(page.getByText(/Output matches the expected result/)).toBeVisible();
  await button('Functions').click();
  await expect(page.getByRole('heading', { name: 'Functions', exact: true })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Review from memory' })).toHaveCount(0);
  await page
    .getByRole('link', { name: /Functions/ })
    .first()
    .click();
  await button('Finish').click();
  await expect(page.getByRole('link', { name: 'Review course' })).toBeVisible();

  await control(request, { now: '2026-10-27T12:00:01+00:00' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByText(/available books in a list/)).toBeVisible();
  await expect(page.getByText(/Use books.filter/)).toHaveCount(0);
  await page
    .getByRole('heading', { name: 'Review from memory' })
    .evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await capture(page, info, 'mobile-review');
  await button('Show answer').click();
  await expect(button('I remembered')).toHaveCount(0);
  await button('Practice again').click();
  await expect(page.getByText(/Come back tomorrow/)).toBeVisible();
  await control(request, { now: '2026-10-28T12:00:02+00:00' });
  await page.reload();
  await page.getByLabel('Your answer from memory').fill('books.filter(b => b.available)');
  await button('Show answer').click();
  await expect(page.getByText(/Use books.filter/)).toBeVisible();
  await capture(page, info, 'compare-answers');
  await button('I remembered').click();
  await expect(page.getByText(/Your quiz score stays the same/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Continue Learning' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Review from memory' })).toHaveCount(0);
  const progress = await api<{
    quiz_attempts: number;
    quiz_score: number;
    status: string;
    recall_history: unknown[];
  }>(request, world.learner, '/progress/modules/' + world.course.id + '/' + world.lessons[0].id);
  expect(progress).toMatchObject({ quiz_attempts: 2, quiz_score: 100, status: 'completed' });
  expect(progress.recall_history).toHaveLength(2);
  expect(JSON.stringify(progress)).not.toContain('books.filter(b => b.available)');
  expect(errors).toEqual([]);
});

test('STUDY-08 — changed and revoked shared questions leave the review queue', async ({
  browser,
  baseURL,
  page,
  world,
  request,
}) => {
  const url = `/courses/${world.course.id}`;
  const lesson = url + '/modules/' + world.lessons[0].id;
  await login(page, world.author);
  await page.goto('/paths/' + world.path.id);
  await share(page, world.learner.email);
  await login(page, world.learner);
  await page.goto(url);
  await expect(page.getByText('Course not found')).toBeVisible();
  await login(page, world.author);
  await page.goto(url);
  await share(page, world.learner.email);
  await login(page, world.learner);
  await page.goto(lesson);
  await page.getByRole('button', { name: /^Quiz/ }).click();
  for (const name of ['Six', 'Eight', 'Submit Quiz'])
    await page.getByRole('button', { name, exact: true }).click();
  await expect(page.getByText(/Review tomorrow/)).toBeVisible();
  await control(request, { now: '2026-10-27T12:00:01+00:00' });
  await page.goto('/');
  await expect(page.getByText('Two plus three?')).toBeVisible();
  await login(page, world.author);
  await page.goto(lesson + '/edit');
  await page.getByRole('button', { name: /^Quiz/ }).click();
  await page.getByLabel('Question 1', { exact: true }).fill('Three plus two?');
  await saveModule(page);
  await login(page, world.learner);
  await expect(page.getByRole('heading', { name: 'Continue Learning' })).toBeVisible();
  await expect(page.getByText('Two plus three?')).toHaveCount(0);
  await page.goto(lesson);
  await page.getByText('Attempt history').click();
  await expect(page.getByText('Two plus three?')).toBeVisible();
  await login(page, world.author);
  await page.goto(lesson + '/edit');
  await page.getByRole('button', { name: /^Quiz/ }).click();
  await page.getByLabel('Question 1', { exact: true }).fill('Two plus three?');
  await saveModule(page);
  await login(page, world.learner);
  await expect(page.getByText('Two plus three?')).toBeVisible();
  await page.goto(lesson);
  await page.getByText('Attempt history').click();
  await expect(page.getByText('Two plus three?')).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page).toHaveURL(url);
  const author = await browser.newPage({ baseURL });
  try {
    await login(author, world.author);
    await author.goto(url);
    await openSharing(author);
    const revoke = author.getByRole('button', { name: 'Revoke access for ' + world.learner.email });
    await revoke.click();
    await expect(revoke).toHaveCount(0);
  } finally {
    await author.close();
  }
  // Return through SPA history with the original learner's query cache still warm.
  await page.goBack();
  await expect(page).toHaveURL(lesson);
  await expect(page.getByText(/not found/i).first()).toBeVisible();
  await expect(page.getByText('Attempt history')).toHaveCount(0);
  await expect(page.getByText('Two plus three?')).toHaveCount(0);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Continue Learning' })).toBeVisible();
  await expect(page.getByText('Two plus three?')).toHaveCount(0);
  await page.goto(lesson);
  await expect(page.getByText(/not found/i).first()).toBeVisible();
});
