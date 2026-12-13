import { expect, test } from '@playwright/test';

test('Hosted JavaScript runs in a disposable frame with no network access', async ({ page }) => {
  await page.goto('/login');
  let sent = false;
  await page.route('**/runner-network-probe', route => {
    sent = true;
    return route.fulfill({ body: 'received' });
  });
  const results = await page.evaluate(async () => {
    const runnerPath = '/src/services/hostedRunner.ts';
    const sourcePath = '/src/services/codeExecution.ts';
    const { runHosted } = await import(/* @vite-ignore */ runnerPath);
    const { javascriptWorkerSource } = await import(/* @vite-ignore */ sourcePath);
    const calculate = await runHosted(javascriptWorkerSource, 'console.log(6 * 7)');
    const policy = await runHosted(javascriptWorkerSource, `
      const xhr = new XMLHttpRequest();
      xhr.open('GET', ${JSON.stringify(location.origin + '/runner-network-probe')}, false);
      try { xhr.send(); console.log('connected'); } catch { console.log('blocked'); }
    `);
    return [calculate.output, policy.output];
  });
  expect(sent).toBe(false);
  expect(results).toEqual(['42', 'blocked']);
  await expect(page.locator('iframe[sandbox]')).toHaveCount(0);
});
