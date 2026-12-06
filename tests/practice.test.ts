import { expect, it } from 'vitest';
import { createState } from '../src/sim/state';
import { step } from '../src/sim/engine';
import { LIMIT } from '../src/sim/data';

it('keeps both armies and keeps from attacking throughout practice, beyond the battle deadline', () => {
  const s = createState(17, { practice: true, ai: false, director: false });
  const keep = s.sites.find((site) => site.id === 'dusk')!;
  for (const u of s.units) {
    u.x = keep.x;
    u.z = keep.z;
  }
  for (const site of s.sites.filter((site) => site.kind === 'seat')) site.owner = 'player';
  const health = s.units.map((u) => u.hp);
  step(s, LIMIT + 10);
  expect(s.winner).toBeNull();
  expect(s.units.map((u) => u.hp)).toEqual(health);
  expect(keep.hp).toBe(keep.maxHp);
  expect(s.events.some((e) => ['arrow', 'hit', 'death'].includes(e.type))).toBe(false);
  expect(s.gold.player).toBeGreaterThan(150);
});
