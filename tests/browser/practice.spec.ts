import { test, expect } from '@playwright/test';

test('learns on the field and deliberately starts a fresh battle', async ({ page }, info) => {
  test.setTimeout(90000);
  await page.goto('/');
  await page.getByRole('button', { name: 'Learn to play' }).click();
  const guide = page.getByRole('complementary', { name: 'Battlefield practice' });
  await expect(guide).toContainText('Veyra holds fire');
  const next = guide.getByRole('button', { name: 'Next' });
  await page.locator('[data-action="move"]').click();
  await page.locator('.battlefield canvas').click({ position: { x: 500, y: 400 } });
  await expect(guide).toContainText('Move order given');
  await next.click();
  await page.getByRole('button', { name: 'About Elderfen', exact: true }).click();
  await expect(guide).toContainText('Place inspected');
  await page.locator('#site-close').click();
  await next.click();
  await page.locator('[data-recruit="moth"]').click();
  await expect(guide).toContainText('Recruitment queued');
  await page.screenshot({ path: info.outputPath('practice.png') });
  await next.click();
  await page.locator('#atlas-open').click();
  await page.locator('#atlas-close').click();
  await expect(guide).toContainText('Atlas opened');
  await next.click();
  await next.click();
  await page.locator('#chat-toggle').click();
  await expect(page.getByLabel('Message the queen')).toBeVisible();
  await next.click();
  await guide.getByRole('button', { name: 'Back' }).click();
  await expect(guide).toContainText('Write to Veyra');
  await next.click();
  await guide.getByRole('button', { name: 'Start fresh battle' }).click();
  await expect(guide).toHaveCount(0);
  const fresh = await page.evaluate(() => (window as any).__ASHEN__.snapshot());
  expect(fresh.options.ai).toBe(true);
  expect(fresh.journal).toHaveLength(0);
  expect(fresh.tick).toBeLessThan(100);
});

test('keeps practice readable in short landscape and portrait', async ({ page }, info) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Learn to play' }).click();
  const card = page.locator('#field-school');
  await expect(card).toBeVisible();
  for (const [width, height] of [
    [844, 390],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.screenshot({ path: info.outputPath('practice-' + width + '.png') });
    const box = (await card.boundingBox())!;
    const dock = (await page.locator('.command-panel').boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(dock.y);
    await card.getByRole('button', { name: 'Next' }).click();
  }
});
