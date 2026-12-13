import { test, expect, api, control, login, share } from './fixtures';
import type { Page, TestInfo } from '@playwright/test';

async function capture(page: Page, info: TestInfo, name: string) {
  await expect(page.locator('main')).toBeVisible();
  await expect(page.locator('vite-error-overlay')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await info.attach(name, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function enroll(page: Page, lesson: string) {
  await page.goto(lesson);
  await page.getByRole('button', { name: /^Quiz/ }).click();
  for (const name of ['Six', 'Eight', 'Submit Quiz']) await button(page, name).click();
  await page.getByRole('link', { name: /Teach the AI/ }).click();
  await button(page, 'Schedule my check').click();
  await expect(page.getByText(/Scheduled for/)).toBeVisible();
}

test('STUDY-09 — teach, apply a week later, lock recall and recover feedback', async ({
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
  const url = '/courses/' + world.course.id;
  await api(request, world.author, url, 'PUT', { visibility: 'public' });
  const balance = async () =>
    (await api<{ token_balance: number }>(request, world.learner, '/auth/me')).token_balance;
  const before = await balance();
  await login(page, world.learner);
  await enroll(page, url + '/modules/' + world.lessons[0].id);
  await page.getByLabel('Explain it to a beginner').fill('Put the two groups together and count them.');
  await button(page, 'Ask my student').click();
  await expect(page.getByText('Why count each object only once?')).toBeVisible();
  await capture(page, info, 'weekly-student');
  await page.reload();
  await page
    .getByLabel('What would you clarify?')
    .fill('Counting twice includes objects that are not there.');
  await button(page, 'Save clarification').click();
  await expect(page.getByText('Compare with the lesson')).toBeVisible();
  await control(request, { now: '2026-11-02T11:59:59+00:00' });
  await page.getByRole('link', { name: 'Return to dashboard' }).click();
  await expect(page.getByRole('link', { name: 'Review teaching' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Start one-week check' })).toHaveCount(0);
  await control(request, { now: '2026-11-02T12:00:00+00:00' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  const start = page.getByRole('link', { name: 'Start one-week check' });
  await expect(start).toBeVisible();
  await expect(page.getByText('Two plus three?')).toHaveCount(0);
  await capture(page, info, 'weekly-due');
  await start.click();
  await button(page, 'Start my check').click();
  await expect(page.getByText(/Four owls/)).toBeVisible();
  await expect(page.getByText(/eleven owls|Explain addition|I count both/)).toHaveCount(0);
  await page.getByLabel('Your solution').fill('7 + 4 = 11');
  await expect(button(page, 'Lock solution')).toBeDisabled();
  await page.getByLabel('I worked independently').press('Space');
  await capture(page, info, 'weekly-transfer');
  await button(page, 'Lock solution').press('Enter');
  await expect(page.getByText(/Explain addition/)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Your explanation')).toHaveValue('');
  await expect(page.getByText(/Correct total|eleven owls/)).toHaveCount(0);
  await page.getByLabel('Your explanation').fill('Count groups.');
  await page.getByLabel(/I used help/).check();
  await button(page, 'Lock explanation').click();
  await expect(page.getByText('Both answers are saved')).toBeVisible();
  expect(errors).toEqual([]);
  await control(request, { fault: 'unavailable' });
  await button(page, 'Get feedback').click();
  await expect(page.getByText(/Could not confirm/)).toBeVisible();
  expect(await balance()).toBe(before - 2);
  await control(request, { fault: null });
  await page.reload();
  await button(page, 'Get feedback').click();
  await expect(page.getByText('Application · Met the criteria')).toBeVisible();
  await expect(page.getByText('Recall · Needs practice')).toBeVisible();
  await page.getByLabel('Your correction after feedback').fill('Only count each object once.');
  await button(page, 'Save correction').click();
  await expect(page.getByText('Correction saved separately')).toBeVisible();
  await page.reload();
  await expect(page.getByText('7 + 4 = 11')).toBeVisible();
  await capture(page, info, 'weekly-results');
  await page.getByRole('link', { name: 'Return to dashboard' }).click();
  await page.getByText(/1 of 1 due checks started/).click();
  await expect(page.getByText(/1 of 1 independent answers/)).toBeVisible();
  await expect(page.getByText(/1 with help/)).toBeVisible();
  expect(await balance()).toBe(before - 3);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(page.getByText((before - 3) + ' credits', { exact: true })).toBeVisible();
});

test('STUDY-10 — skip teaching, return late and lose shared access', async ({
  page,
  world,
  request,
  browser,
  baseURL,
}) => {
  const url = '/courses/' + world.course.id;
  const author = await browser.newPage({ baseURL });
  try {
    await login(author, world.author);
    await author.goto(url);
    await share(author, world.learner.email);
    await login(page, world.learner);
    await enroll(page, url + '/modules/' + world.lessons[0].id);
    await page.getByRole('link', { name: 'Skip teaching for now' }).click();
    await expect(page.getByText(/Teaching optional/)).toBeVisible();
    await control(request, { now: '2026-11-06T12:00:00+00:00' });
    await page.reload();
    await page.getByText(/0 of 1 due checks started/).click();
    await expect(page.getByText(/1 unanswered/)).toHaveCount(2);
    await page.getByRole('link', { name: 'Start one-week check' }).click();
    await button(page, 'Start my check').click();
    await expect(page.getByText(/Four owls/)).toBeVisible();
    await page.getByRole('link', { name: 'Back to dashboard' }).click();
    await expect(page.getByText(/Started 11 days after scheduling/)).toBeVisible();
    await page.getByRole('link', { name: 'Resume problem' }).click();
    await page.getByLabel('Your solution').fill('Eleven');
    await page.getByLabel('I worked independently').check();
    const revoke = author.getByRole('button', { name: 'Revoke access for ' + world.learner.email });
    await revoke.click();
    await expect(revoke).toHaveCount(0);
    await button(page, 'Lock solution').click();
    await expect(page.getByText(/This check could not be opened/)).toBeVisible();
    await expect(page.getByText(/Four owls/)).toHaveCount(0);
    await expect(page.getByLabel('Your solution')).toHaveCount(0);
    await page.getByRole('link', { name: 'Back to dashboard' }).click();
    await page.goBack();
    await expect(page.getByText(/This check could not be opened/)).toBeVisible();
    await expect(page.getByText(/Four owls/)).toHaveCount(0);
    await page.getByRole('link', { name: 'Back to dashboard' }).click();
    await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Resume problem' })).toHaveCount(0);
  } finally {
    await author.close();
  }
});
