const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright');

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('application starts without uncaught JavaScript errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.reload();
  await expect(page.locator('#tasksView')).toBeVisible();
  await expect(page.locator('#dailyPrayerTasks [data-daily-prayer]')).toHaveCount(5);
  expect(errors).toEqual([]);
});

test('capture mobile visual evidence for dashboard and Adhkar', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: testInfo.outputPath('home-390.png'), fullPage: false });
  await page.locator('#nav [data-view="dhikrView"]').click();
  await page.locator('#dhikrView').scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  await page.screenshot({ path: testInfo.outputPath('adhkar-390.png'), fullPage: false });
});

test('keyboard skip link moves focus to the main content', async ({ page }) => {
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip-link')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();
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
    for (const other of keys) {
      const checkbox = page.locator(`[data-daily-prayer="${other}"]`);
      if (keys.indexOf(other) <= keys.indexOf(key)) await expect(checkbox).toBeChecked();
      else await expect(checkbox).not.toBeChecked();
    }
  }
  await expect(page.locator('#prayerDailyProgress')).toHaveText('5 / 5');
  await expect(page.locator('#percent')).toHaveText('100%');
  await page.reload();
  for (const key of keys) await expect(page.locator(`[data-daily-prayer="${key}"]`)).toBeChecked();
  await expect(page.locator('#prayerDailyProgress')).toHaveText('5 / 5');
});

test('prayer day rollover archives yesterday without carrying completions forward', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.addInitScript(() => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const key = yesterday.getFullYear() + '-' + String(yesterday.getMonth() + 1).padStart(2, '0') + '-' + String(yesterday.getDate()).padStart(2, '0');
    localStorage.setItem('adel-taskflow-daily-prayers-v1', JSON.stringify({
      date: key,
      completed: { fajr: true },
      history: {}
    }));
  });
  await page.goto('./');
  await expect(page.locator('[data-daily-prayer="fajr"]')).not.toBeChecked();
  const history = await page.evaluate(() => JSON.parse(localStorage.getItem('adel-taskflow-daily-prayers-v1')));
  expect(history.history).toBeTruthy();
  expect(Object.values(history.history).some(day => day.fajr === true)).toBe(true);
  await context.close();
});

test('task creation, completion review, progress, and persistence work', async ({ page }) => {
  await page.locator('#add').click();
  await page.locator('#title').fill('Playwright test task');
  await page.locator('#taskForm button[type="submit"]').click();
  const task = page.locator('#tasks .task').filter({ hasText: 'Playwright test task' });
  await expect(task).toBeVisible();
  await task.locator('[data-check]').click();
  await expect(page.locator('#completionDialog')).toBeVisible();
  await page.locator('#completionRange').evaluate(el => { el.value = '100'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.locator('#completionForm button[type="submit"]').click();
  await expect(task).toHaveClass(/done/);
  await expect(page.locator('#completed')).toHaveText('1');
  await page.reload();
  await expect(page.locator('#tasks .task').filter({ hasText: 'Playwright test task' })).toHaveClass(/done/);
});

test('Adhkar counters update and survive a refresh', async ({ page }) => {
  await page.locator('#nav [data-view="dhikrView"]').click();
  const counter = page.locator('.dhikr-card').filter({ hasText: 'الاستغفار' }).locator('.dhikr-count');
  await expect(counter).toHaveText('0');
  await page.locator('[data-dhikr="istighfar"]').click();
  await expect(counter).toHaveText('1');
  await page.locator('[data-dhikr="istighfar"]').dblclick();
  await expect(counter).toHaveText('3');
  await page.reload();
  await page.locator('#nav [data-view="dhikrView"]').click();
  await expect(page.locator('.dhikr-card').filter({ hasText: 'الاستغفار' }).locator('.dhikr-count')).toHaveText('3');
});

test('Adhkar garden renders lazily and handles maximum plant counts', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.addInitScript(() => {
    const now = new Date();
    const date = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    localStorage.setItem('adel-taskflow-dhikr-garden-v1', JSON.stringify({
      total: { istighfar: 180, tasbih: 100, tahmid: 100 },
      daily: {},
      date
    }));
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('./');
  await expect(page.locator('#gardenSvg')).toBeEmpty();
  await page.locator('#nav [data-view="dhikrView"]').click();
  await expect(page.locator('#gardenPlants')).toHaveText('300');
  await expect(page.locator('#gardenSvg circle').first()).toBeVisible();
  expect(errors).toEqual([]);
  await context.close();
});

test('reduced-motion preference disables animated SVG particles', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('./');
  await page.locator('#nav [data-view="dhikrView"]').click();
  await expect(page.locator('#gardenSvg animate')).toHaveCount(0);
  await context.close();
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
