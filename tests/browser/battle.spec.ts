import { test, expect } from '@playwright/test';
test('plays a local battle through real controls, diplomacy, pause and replay download', async ({
  page,
}, info) => {
  const errors: string[] = [],
    external: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (!r.url().startsWith('http://127.0.0.1:5180') && !r.url().startsWith('data:'))
      external.push(r.url());
  });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__ASHEN__);
  await page.screenshot({ path: info.outputPath('title.png') });
  await page.getByRole('button', { name: 'ENTER THE REALM' }).click();
  await expect(page.locator('#title-screen')).toBeHidden();
  await page.getByRole('button', { name: 'Pause battle' }).click();
  await expect(page.locator('#pause-screen')).toBeVisible();
  await page.locator('[data-recruit="kiln"]').click();
  const state = await page.evaluate(() => (window as any).__ASHEN__.snapshot());
  expect(state.sites.find((s: any) => s.id === 'dawn').queue).toContain('kiln');
  const destination = await page.evaluate(() => (window as any).__ASHEN__.screen({ x: 0, z: 0 }));
  await page.mouse.click(destination.x - 18, destination.y + 40, { button: 'right' });
  const ordered = await page.evaluate(() => (window as any).__ASHEN__.snapshot());
  expect(
    ordered.units.filter((u: any) => u.side === 'player').every((u: any) => u.orders.length > 0),
  ).toBe(true);
  await page.locator('#chat-toggle').click();
  await page
    .getByLabel('Message the queen')
    .fill('I propose a mutual ceasefire for 30 seconds. Neither side pays.');
  await page.getByLabel('Message the queen').press('Enter');
  await expect(page.locator('#proposal')).toContainText('30s ceasefire', { timeout: 35000 });
  await page.getByLabel('Message the queen').fill('yes');
  await page.getByLabel('Message the queen').press('Enter');
  expect(
    (await page.evaluate(() => (window as any).__ASHEN__.snapshot())).agreements[0].terms.some(
      (t: any) => t.op === 'peace',
    ),
  ).toBe(true);
  await page.evaluate(() => (window as any).__ASHEN__.advance(160));
  const after = await page.evaluate(() => (window as any).__ASHEN__.snapshot());
  expect(after.units.filter((u: any) => u.side === 'player')).toHaveLength(5);
  await page.screenshot({ path: info.outputPath('battle.png') });
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'SAVE REPLAY', exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/ashen-crown.*json/);
  await download.saveAs(info.outputPath('battle.json'));
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});

test('small-screen controls fit, drafts remain editable, and a battle can finish and restart', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/');
  await page.getByRole('button', { name: 'ENTER THE REALM' }).click();
  await page.getByRole('button', { name: 'Pause battle' }).click();
  for (const selector of ['.command-panel', '.chat-panel', '.scoreboard']) {
    const b = await page.locator(selector).boundingBox();
    expect(b).not.toBeNull();
    expect(b!.x).toBeGreaterThanOrEqual(0);
    expect(b!.y).toBeGreaterThanOrEqual(0);
    expect(b!.x + b!.width).toBeLessThanOrEqual(844);
    expect(b!.y + b!.height).toBeLessThanOrEqual(390);
  }
  const panels = await page
    .locator('.command-panel, .chat-panel')
    .evaluateAll((elements) => elements.map((e) => e.getBoundingClientRect().toJSON()));
  expect(panels[0].right <= panels[1].left || panels[0].bottom <= panels[1].top).toBe(true);
  await page.locator('#chat-toggle').click();
  await page
    .getByLabel('Message the queen')
    .fill('I promise to leave Saltmere unclaimed for 40 seconds.');
  await page.getByLabel('Message the queen').press('Enter');
  await expect(page.locator('#proposal')).toContainText('Saltmere', { timeout: 35000 });
  await page.getByLabel('Message the queen').fill('sign');
  await page.getByLabel('Message the queen').press('Enter');
  await expect(page.locator('#pact')).toContainText('Saltmere');
  const pledge = await page.evaluate(() => (window as any).__ASHEN__.snapshot().agreements[0]);
  expect(pledge.terms).toEqual([
    expect.objectContaining({ op: 'protect', from: 'player', item: 'saltmere', amount: 40 }),
  ]);
  expect(pledge.terms[0].after ?? 0).toBe(0);
  await page.screenshot({ path: info.outputPath('short-screen.png') });
  await page.evaluate(() => (window as any).__ASHEN__.command({ type: 'surrender' }));
  await expect(page.locator('#ending')).toContainText('Veyra holds the realm.');
  await page.getByRole('button', { name: 'ANOTHER BATTLE' }).click();
  await expect(page.locator('#ending')).toBeHidden();
  expect((await page.evaluate(() => (window as any).__ASHEN__.snapshot())).winner).toBeNull();
});

test('portrait layout and selection input remain usable', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'ENTER THE REALM' }).click();
  await page.getByRole('button', { name: 'Pause battle' }).click();
  for (const selector of ['.command-panel', '.chat-panel', '.top-right']) {
    const b = await page.locator(selector).boundingBox();
    expect(b!.x).toBeGreaterThanOrEqual(0);
    expect(b!.x + b!.width).toBeLessThanOrEqual(390);
    expect(b!.y + b!.height).toBeLessThanOrEqual(844);
  }
  await page.screenshot({ path: info.outputPath('portrait.png') });
});

test('renders a running fight and keeps camera and commander controls working', async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'ENTER THE REALM' }).click();
  await page.getByRole('button', { name: 'Pause battle' }).click();
  await page.evaluate(() => {
    const game = (window as any).__ASHEN__,
      s = game.snapshot();
    game.command({
      type: 'order',
      ids: s.units.filter((u: any) => u.side === 'player').map((u: any) => u.id),
      pos: { x: 0, z: 0 },
      attack: true,
    });
    game.advance(280);
    game.focus({ x: -3, z: 0 });
  });
  await page.getByRole('button', { name: 'RESUME BATTLE' }).click();
  await page.mouse.move(650, 370);
  await page.mouse.wheel(0, -430);
  await page.waitForTimeout(800);
  const state = await page.evaluate(() => (window as any).__ASHEN__.snapshot());
  expect(state.events.some((e: any) => e.type === 'hit' || e.type === 'arrow')).toBe(true);
  await page.keyboard.press('c');
  await page.keyboard.press('f');
  await page.screenshot({ path: info.outputPath('combat.png') });
  expect(errors).toEqual([]);
});

test('forms an alliance in the atlas, trades for timber, and develops the new capital', async ({
  page,
}, info) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'ENTER THE REALM' }).click();
  await page.getByRole('button', { name: 'Pause battle' }).click();
  await page.locator('#atlas-open').click();
  await page.getByRole('button', { name: 'Inspect Elderfen' }).press('Enter');
  await page.getByRole('button', { name: /Offer alliance/ }).click();
  await expect(page.locator('#district-detail')).toContainText('Your kingdom');
  await page.screenshot({ path: info.outputPath('atlas.png') });
  await page.locator('#atlas-close').click();
  // Review the first shipment before the rival places its second recruitment order.
  await page.evaluate(() => {
    const game = (window as any).__ASHEN__;
    game.advance(Math.max(0, 110 - game.snapshot().tick));
  });
  await page.locator('#chat-toggle').click();
  await page
    .getByLabel('Message the queen')
    .fill('I will pay 20 gold for 20 of your timber. Will you trade?');
  await page.getByLabel('Message the queen').press('Enter');
  await expect(page.locator('#proposal')).toContainText('20 timber', { timeout: 35000 });
  await page.getByLabel('Message the queen').fill('yes');
  await page.getByLabel('Message the queen').press('Enter');
  await page.locator('#atlas-open').click();
  await page.locator('[data-realm="foundry"]').click();
  await expect(page.locator('#charter-cost')).toContainText('foundry');
  const stock = await page.evaluate(() => (window as any).__ASHEN__.snapshot());
  expect(stock.sites.find((t: any) => t.id === 'elderfen').charter).toBe('foundry');
});

test('inspects a capital and revises a two-sided exchange by courier', async ({ page }, info) => {
  test.setTimeout(75000);
  await page.goto('/');
  await page.getByRole('button', { name: 'ENTER THE REALM' }).click();
  await page.getByRole('button', { name: 'Pause battle' }).click();
  await page.getByRole('button', { name: 'About Elderfen', exact: true }).click();
  await expect(page.locator('#site-purpose')).toContainText('18%');
  await page.locator('#site-close').click();
  await expect(page.locator('[data-recruit="moth"]')).toContainText('Fast capture');
  await page.locator('#chat-toggle').click();
  const input = page.getByLabel('Message the queen');
  const send = async (text: string) => {
    await input.fill(text);
    await input.press('Enter');
  };
  await send('I will give you 13 stone in exchange for 7 of your timber.');
  await expect(page.locator('#proposal')).toContainText('13 stone', { timeout: 25000 });
  await send('Make my payment 9 stone instead. Keep your shipment the same.');
  await expect(page.locator('#proposal')).toContainText('9 stone', { timeout: 25000 });
  const before = await page.evaluate(() => (window as any).__ASHEN__.snapshot());
  expect(before.draft.terms).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ op: 'pay', from: 'player', item: 'stone', amount: 9 }),
      expect.objectContaining({ op: 'pay', from: 'enemy', item: 'timber', amount: 7 }),
    ]),
  );
  await page.screenshot({ path: info.outputPath('correspondence.png') });
  await send('sign');
  await expect(page.locator('#proposal')).toBeHidden();
  const after = await page.evaluate(() => (window as any).__ASHEN__.snapshot());
  expect(after.stone.player).toBeCloseTo(before.stone.player - 9);
  expect(after.timber.player).toBeCloseTo(before.timber.player + 7);
});
