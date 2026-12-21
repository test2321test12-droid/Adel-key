const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright');

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('application starts without uncaught JavaScript errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.reload();
  await expect(page.locator('#tasksView')).toBeVisible();
  await expect(page.locator('#dailyPrayerTasks [data-daily-prayer]')).toHaveCount(5);
  expect(errors).toEqual([]);
});

test('all primary navigation sections open and remain selectable', async ({ page }) => {
  for (const view of ['tasksView', 'reviewView', 'remindersView', 'prayerView', 'dhikrView']) {
    await page.locator(`#nav [data-view="${view}"]`).click();
    await expect(page.locator(`#${view}`)).toBeVisible();
    await expect(page.locator(`#nav [data-view="${view}"]`)).toHaveClass(/active/);
  }
});

test('five prayers toggle independently, update progress, and persist after reload', async ({ page }) => {
  const keys = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  for (const key of keys) {
    await page.locator(`[data-daily-prayer="${key}"]`).check();
    await expect(page.locator(`[data-daily-prayer="${key}"]`)).toBeChecked();
    for (const other of keys.filter(item => item !== key)) {
      await expect(page.locator(`[data-daily-prayer="${other}"]`)).not.toBeChecked();
    }
  }
  await expect(page.locator('#prayerDailyProgress')).toHaveText('5 / 5');
  await expect(page.locator('#percent')).toHaveText('100%');
  await page.reload();
  for (const key of keys) await expect(page.locator(`[data-daily-prayer="${key}"]`)).toBeChecked();
  await expect(page.locator('#prayerDailyProgress')).toHaveText('5 / 5');
});

test('task creation, completion review, progress, and persistence work', async ({ page }) => {
  await page.locator('#add').click();
  await page.locator('#title').fill('Playwright test task');
  await page.locator('#taskForm button[type="submit"]').click();
  const task = page.locator('.task').filter({ hasText: 'Playwright test task' });
  await expect(task).toBeVisible();
  await task.locator('[data-check]').check();
  await expect(page.locator('#completionDialog')).toBeVisible();
  await page.locator('#completionRange').evaluate(el => { el.value = '100'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.locator('#completionForm button[type="submit"]').click();
  await expect(task).toHaveClass(/done/);
  await expect(page.locator('#completed')).toHaveText('1');
  await page.reload();
  await expect(page.locator('.task').filter({ hasText: 'Playwright test task' })).toHaveClass(/done/);
});

test('Adhkar counters update and survive a refresh', async ({ page }) => {
  await page.locator('#nav [data-view="dhikrView"]').click();
  const counter = page.locator('.dhikr-card').filter({ hasText: 'الاستغفار' }).locator('.dhikr-count');
  await expect(counter).toHaveText('0');
  await page.locator('[data-dhikr="istighfar"]').click();
  await expect(counter).toHaveText('١');
  await page.reload();
  await page.locator('#nav [data-view="dhikrView"]').click();
  await expect(page.locator('.dhikr-card').filter({ hasText: 'الاستغفار' }).locator('.dhikr-count')).toHaveText('١');
});

test('mobile widths do not introduce horizontal page overflow', async ({ page }) => {
  for (const width of [320, 375, 390, 414, 768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    const metrics = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      body: document.body.scrollWidth,
      document: document.documentElement.scrollWidth
    }));
    expect(metrics.body, `body overflow at ${width}px: ${JSON.stringify(metrics)}`).toBeLessThanOrEqual(width + 2);
    expect(metrics.document, `document overflow at ${width}px: ${JSON.stringify(metrics)}`).toBeLessThanOrEqual(width + 2);
  }
});

test('axe accessibility scan has no critical or serious WCAG violations', async ({ page }) => {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const severe = results.violations.filter(item => ['critical', 'serious'].includes(item.impact));
  expect(severe.map(item => ({ id: item.id, impact: item.impact, help: item.help }))).toEqual([]);
});
