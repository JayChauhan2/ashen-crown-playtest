import { describe, it, expect } from 'vitest';
import { createState } from '../src/sim/state';
import { command, exportReplay, replay, step } from '../src/sim/engine';
import type { Term } from '../src/sim/treaties';
const match = () => createState(31, { ai: false, director: false });
const propose = (s: ReturnType<typeof match>, terms: Term[]) =>
  command(s, 'enemy', {
    type: 'letter',
    message: 'My terms',
    reply: 'Consider my seal.',
    terms,
    withdraw: false,
  });
describe('negotiated clauses', () => {
  it('revises a compound draft without spending, signs it once and replays delayed payments', () => {
    const s = match();
    const terms: Term[] = [
      { op: 'pay', from: 'player', item: 'stone', amount: 13 },
      { op: 'pay', from: 'enemy', item: 'timber', amount: 7, after: 2, every: 3, times: 2 },
    ];
    propose(s, terms);
    const original = s.draft!.id;
    terms[0].amount = 9;
    propose(s, terms);
    expect(s.stone.player).toBe(24);
    expect(command(s, 'player', { type: 'sign', id: original })).toBeTruthy();
    const id = s.draft!.id;
    expect(command(s, 'player', { type: 'sign', id })).toBeNull();
    expect(s.stone.player).toBe(15);
    expect(command(s, 'player', { type: 'sign', id })).toBeTruthy();
    step(s, 51);
    expect(s.timber.player).toBeCloseTo(30 + 5.1 * 0.8 + 14);
    expect(s.agreements).toHaveLength(0);
    expect(replay(exportReplay(s))).toEqual(s);
  });
  it('checks combined costs and stale ownership before moving anything', () => {
    const s = match();
    const pay: Term = { op: 'pay', from: 'player', item: 'stone', amount: 15 };
    propose(s, [pay, pay]);
    expect(s.draft).toBeNull();
    propose(s, [pay, { op: 'cede', from: 'enemy', item: 'east-mine', amount: 1 }]);
    s.sites.find((t) => t.id === 'east-mine')!.owner = 'neutral';
    expect(command(s, 'player', { type: 'sign', id: s.draft!.id })).toBeTruthy();
    expect(s.stone.player).toBe(24);
  });
  it('enforces conditional and timed restrictions on both sides', () => {
    const s = match();
    propose(s, [
      { op: 'limit-recruitment', from: 'enemy', item: 'kiln', amount: 4, whenOwned: 'east-mine' },
      { op: 'limit-building', from: 'player', item: 'camp', amount: 6 },
      { op: 'protect', from: 'player', item: 'elderfen', amount: 4 },
    ]);
    command(s, 'player', { type: 'sign', id: s.draft!.id });
    expect(command(s, 'enemy', { type: 'recruit', kind: 'kiln' })).toMatch(/treaty/);
    expect(command(s, 'player', { type: 'envoy', site: 'elderfen' })).toMatch(/treaty/);
    expect(command(s, 'player', { type: 'camp', id: s.units[0].id })).toMatch(/treaty/);
    step(s, 40);
    expect(command(s, 'enemy', { type: 'recruit', kind: 'kiln' })).toBeNull();
    expect(command(s, 'player', { type: 'envoy', site: 'elderfen' })).toBeNull();
  });
});

it('settles an immediate exchange atomically when an included ordinary construction order fails', () => {
  const s = match();
  const gold = s.gold.player;
  propose(s, [
    { op: 'pay', from: 'player', item: 'gold', amount: 42 },
    { op: 'build-foundry', from: 'enemy', item: 'elderfen', amount: 1 },
  ]);
  expect(command(s, 'player', { type: 'sign', id: s.draft!.id })).toBeTruthy();
  expect(s.gold.player).toBe(gold);
  expect(s.agreements).toEqual([]);
});

it('checks ownership on the delivery tick and keeps an unconditional upfront payment', () => {
  for (const losesMine of [false, true]) {
    const s = match();
    propose(s, [
      { op: 'pay', from: 'player', item: 'gold', amount: 12 },
      { op: 'pay', from: 'enemy', item: 'stone', amount: 5, after: 20, whenOwned: 'east-mine' },
    ]);
    const startingGold = s.gold.player;
    command(s, 'player', { type: 'sign', id: s.draft!.id });
    expect(s.gold.player).toBe(startingGold - 12);
    step(s, 199);
    if (losesMine) s.sites.find((site) => site.id === 'east-mine')!.owner = 'neutral';
    const beforeDue = s.stone.player;
    step(s);
    expect(s.stone.player - beforeDue).toBeCloseTo(0.065 + (losesMine ? 0 : 5));
    expect(s.agreements).toHaveLength(0);
  }
});
