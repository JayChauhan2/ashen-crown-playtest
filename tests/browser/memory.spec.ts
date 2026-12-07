import { test, expect } from '@playwright/test';

test('a ruler recalls a private letter from an earlier battle after a reload', async ({
  page,
}, info) => {
  test.setTimeout(180000);
  const begin = async () => {
    await page.getByRole('button', { name: 'ENTER THE REALM' }).click();
    await page.getByRole('button', { name: 'Pause battle' }).click();
    await page.locator('#chat-toggle').click();
    await page.locator('#audience').selectOption('elderfen');
  };
  const send = async (text: string) => {
    await page.locator('#message').fill(text);
    await page.locator('#message').press('Enter');
    await expect(page.locator('#chat-log .queen-message').last()).toBeVisible({ timeout: 60000 });
  };
  await page.goto('/');
  await begin();
  await send('Between us, the name of my flagship is Copper Heron. Remember that name.');
  await page.reload();
  await begin();
  await send('What was the name of the flagship I told you about before?');
  await expect(page.locator('#chat-log .queen-message').last()).toContainText(
    /You wrote, .*Copper Heron/i,
    {
      timeout: 65000,
    },
  );
  await page.locator('.chat-panel').screenshot({ path: info.outputPath('remembered-letter.png') });
});
