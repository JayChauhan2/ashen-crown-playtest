import { test, expect } from '@playwright/test';

test('negotiates a field company, examines its ruler and hears the public council', async ({
  page,
}, info) => {
  test.setTimeout(200000);
  await page.goto('/');
  await page.getByRole('button', { name: 'ENTER THE REALM' }).click();
  await page.getByRole('button', { name: 'Pause battle' }).click();
  await page.locator('#atlas-open').click();
  await page.locator('[data-capital="elderfen"]').click();
  await page.locator('#atlas-write').click();
  await expect(page.locator('#ruler-name')).toHaveText('Queen Ilyen');
  await page.locator('#meet-ruler').click();
  await expect(page.locator('.portrait-stage canvas')).toBeVisible({ timeout: 20000 });
  await page.getByRole('slider').fill('32');
  await page.getByRole('dialog').screenshot({ path: info.outputPath('elderfen-portrait.png') });
  await page.getByRole('button', { name: 'Close portrait' }).click();
  const send = async (text: string) => {
    await page.locator('#message').fill(text);
    await page.locator('#message').press('Enter');
  };
  await send(
    'I offer you 120 gold for one of your Lantern moth companies. Will you sell it to me?',
  );
  await expect(page.locator('#proposal')).toContainText('Lantern moths', { timeout: 85000 });
  await expect(page.locator('#proposal')).toContainText('120 gold');
  await send('sign');
  await expect(page.locator('#proposal')).toBeHidden();
  expect(
    await page.evaluate(() =>
      (window as any).__ASHEN__
        .snapshot()
        .units.some((u: any) => u.kind === 'moth' && u.side === 'player'),
    ),
  ).toBe(true);
  await page.locator('#audience').selectOption('all');
  await send('Which supplies or troops would each of you like to buy?');
  await expect(page.locator('#chat-log .queen-message')).toHaveCount(6, { timeout: 85000 });
  await expect(page.locator('#chat-log')).not.toContainText('120 gold');
  await page.locator('.chat-panel').screenshot({ path: info.outputPath('public-council.png') });
  await page.locator('#audience').selectOption('veyra');
  await expect(page.locator('#chat-log')).not.toContainText('120 gold');
  await expect(page.locator('.site-art').first()).toHaveCSS('width', '28px');
});
