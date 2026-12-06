import { describe, expect, it } from 'vitest';
import { command, exportReplay, replay, step } from '../src/sim/engine';
import { createState, spawn } from '../src/sim/state';
import { route } from '../src/sim/path';
import { DT, STATS, walkable } from '../src/sim/data';
import { runDirector, proposeCache } from '../src/sim/director';
import { rivalOrders } from '../src/ai/rival';

const quiet = () => createState(12, { ai: false, director: false });
describe('authoritative RTS simulation', () => {
  it('replays model decisions with their consequences and the original player wording', () => {
    const s = quiet();
    const decision = {
      type: 'council',
      action: 'peace',
      message: 'Let the wounded rest.',
      reply: 'We can discuss terms.',
    } as const;
    expect(command(s, 'player', decision)).toBeTruthy();
    expect(command(s, 'enemy', decision)).toBeNull();
    expect(s.events.some((e) => e.text === decision.message)).toBe(true);
    expect(command(s, 'player', { type: 'accept', proposal: s.proposal!.id })).toBeNull();
    step(s, 10);
    expect(replay(exportReplay(s))).toEqual(s);
  });
  it('binds a named-seat promise to the seat in the player’s message', () => {
    const s = quiet();
    const message = 'I promise to leave Saltmere alone.';
    const promise = { type: 'council', message, action: 'promise:elderfen', reply: '' } as const;
    expect(command(s, 'enemy', promise)).toBeTruthy();
    expect(s.pact).toBeNull();
    expect(command(s, 'enemy', { ...promise, action: 'promise:saltmere' })).toBeNull();
    expect(s.pact?.site).toBe('saltmere');
  });
  it('charges once for a camp and heals nearby allies of its owner', () => {
    const s = quiet(),
      warden = s.units.find((u) => u.kind === 'warden' && u.side === 'player')!;
    warden.x = -12;
    warden.z = 32;
    warden.hp = 40;
    const gold = s.gold.player,
      build = { type: 'camp', id: warden.id } as const;
    expect(command(s, 'player', build)).toBeNull();
    expect(command(s, 'player', build)).toBeTruthy();
    expect(s.gold.player).toBe(gold - 55);
    step(s, 20);
    expect(warden.hp).toBeGreaterThan(40);
  });
  it('resolves equal duels simultaneously regardless of unit insertion order', () => {
    for (const reverse of [false, true]) {
      const s = quiet();
      s.units = [];
      const p = spawn(s, 'player', 'warden', { x: -14, z: 0 });
      const e = spawn(s, 'enemy', 'warden', { x: -13, z: 0 });
      if (reverse) s.units.reverse();
      step(s, 20);
      expect(p.hp).toBeCloseTo(e.hp);
      p.hp = e.hp = 1;
      p.cooldown = e.cooldown = 0;
      step(s);
      expect(s.units).toHaveLength(0);
      expect(s.kills.player).toBe(1);
      expect(s.kills.enemy).toBe(1);
    }
  });
  it('replays a whole match exactly, including AI, training, diplomacy and director outcomes', () => {
    const s = createState(71);
    for (let t = 0; t < 6000 && !s.winner; t++) {
      if (t % 70 === 0) for (const c of rivalOrders(s, 'player')) command(s, 'player', c);
      if (t === 400) command(s, 'player', { type: 'chat', text: 'Let us agree a truce.' });
      if (t === 401) command(s, 'player', { type: 'accept', proposal: s.proposal!.id });
      step(s);
    }
    expect(replay(JSON.parse(JSON.stringify(exportReplay(s))))).toEqual(s);
    expect(s.frames.length).toBeGreaterThan(10);
    expect(s.winner).not.toBeNull();
    expect(s.events.some((e) => e.type === 'capture')).toBe(true);
  });
  it('does not allow negative spending, enemy control, duplicate commanders or nonfinite orders', () => {
    const s = quiet(),
      enemy = s.units.find((u) => u.side === 'enemy')!;
    const before = structuredClone(enemy);
    expect(
      command(s, 'player', { type: 'order', ids: [enemy.id], pos: { x: -40, z: 0 } }),
    ).toBeTruthy();
    expect(enemy).toEqual(before);
    expect(
      command(s, 'player', { type: 'order', ids: [s.units[0].id], pos: { x: NaN, z: 0 } }),
    ).toBeTruthy();
    expect(command(s, 'player', { type: 'recruit', kind: 'commander' })).toBeTruthy();
    for (let i = 0; i < 20; i++) command(s, 'player', { type: 'recruit', kind: 'moth' });
    expect(s.gold.player).toBeGreaterThanOrEqual(0);
    expect(s.sites[0].queue).toHaveLength(1);
  });
  it('keeps routes across the valley within playable ground', () => {
    for (const from of [
      { x: -30, z: -12 },
      { x: 0, z: 0 },
      { x: 2, z: 21 },
      { x: 20, z: 15 },
      { x: -4.7, z: 5 },
    ]) {
      for (const to of [
        { x: 30, z: 25 },
        { x: 0, z: -21 },
        { x: -35, z: -30 },
        { x: 0, z: 21 },
        { x: 4.7, z: 12 },
      ]) {
        let previous = from;
        for (const next of route(from, to)) {
          for (let t = 0; t <= 1; t += 0.02)
            expect(
              walkable({
                x: previous.x + (next.x - previous.x) * t,
                z: previous.z + (next.z - previous.z) * t,
              }),
            ).toBe(true);
          previous = next;
        }
      }
    }
  });
  it('follows a multi-waypoint route across the valley', () => {
    const s = quiet();
    const unit = s.units[0];
    unit.x = -4.13;
    unit.z = -3.14;
    unit.orders = [{ type: 'attack', pos: { x: -1, z: -22.4 } }];
    unit.path = [
      { x: -6, z: -22.4 },
      { x: -1, z: -22.4 },
    ];
    for (let tick = 0; tick < 150; tick++) {
      step(s);
      expect(walkable(unit)).toBe(true);
    }
    expect(unit.z).toBeLessThan(-15);
  });
  it('captures only with uncontested presence and actually awards seat power', () => {
    const s = quiet(),
      seat = s.sites.find((t) => t.id === 'elderfen')!;
    const p = spawn(s, 'player', 'kiln', seat),
      e = spawn(s, 'enemy', 'kiln', { x: seat.x + 4.9, z: seat.z });
    step(s, 50);
    expect(seat.owner).toBe('neutral');
    e.x = 30;
    e.z = 30;
    p.hp = p.maxHp;
    step(s, 100);
    expect(seat.owner).toBe('player');
    expect(s.score.player).toBe(0);
    expect(s.sites.find((t) => t.id === 'reed-mill')?.owner).toBe('player');
    for (const id of ['saltmere', 'glasscourt']) s.sites.find((t) => t.id === id)!.owner = 'player';
    const before = s.score.player;
    step(s, 10);
    expect(s.score.player).toBeCloseTo(before + 1);
  });
  it('truce stops combat and capture, expires, and deliberate attacks break it with a trust cost', () => {
    const s = quiet();
    s.units = [];
    const p = spawn(s, 'player', 'warden', { x: -10, z: 0 }),
      e = spawn(s, 'enemy', 'warden', { x: -9, z: 0 });
    command(s, 'player', { type: 'chat', text: 'Peace for thirty seconds?' });
    command(s, 'player', { type: 'accept', proposal: s.proposal!.id });
    step(s, 20);
    expect(p.hp).toBe(p.maxHp);
    expect(e.hp).toBe(e.maxHp);
    command(s, 'player', { type: 'order', ids: [p.id], pos: e, target: e.id, attack: true });
    expect(s.pact).toBeNull();
    expect(s.trust).toBe(25);
    step(s, 10);
    expect(e.hp).toBeLessThan(e.maxHp);
    const q = quiet();
    command(q, 'player', { type: 'chat', text: 'truce' });
    command(q, 'player', { type: 'accept', proposal: q.proposal!.id });
    step(q, 300);
    expect(q.pact).toBeNull();
  });
  it('a kept pledge pays once, while a broken pledge costs trust', () => {
    const s = quiet();
    command(s, 'player', { type: 'chat', text: 'I promise to leave Elderfen alone.' });
    const gold = s.gold.player;
    step(s, 450);
    expect(s.pact).toBeNull();
    expect(s.gold.player).toBeCloseTo(gold + 450 * DT * 4 + 50);
    expect(s.trust).toBe(67);
    const q = quiet();
    command(q, 'player', { type: 'chat', text: 'I promise to leave Elderfen alone.' });
    spawn(
      q,
      'player',
      'warden',
      q.sites.find((t) => t.id === 'elderfen')!,
    );
    step(q);
    expect(q.trust).toBe(25);
  });
  it('cannot chain free ceasefires or erase a promise by accepting another agreement', () => {
    const s = quiet();
    command(s, 'player', { type: 'chat', text: 'truce' });
    command(s, 'player', { type: 'accept', proposal: s.proposal!.id });
    step(s, 300);
    command(s, 'player', { type: 'chat', text: 'truce' });
    expect(s.proposal).toBeNull();
    const q = quiet();
    command(q, 'player', { type: 'chat', text: 'I promise to spare Elderfen.' });
    command(q, 'player', { type: 'chat', text: 'truce' });
    expect(q.proposal).toBeNull();
    expect(q.pact?.kind).toBe('pledge');
  });
  it('training spends once, takes time, obeys rally routes, and respects army caps', () => {
    const s = quiet();
    command(s, 'player', { type: 'rally', pos: { x: 13, z: 21 } });
    expect(command(s, 'player', { type: 'recruit', kind: 'kiln' })).toBeNull();
    expect(s.gold.player).toBe(95);
    const count = s.units.length;
    step(s, 50);
    expect(s.units.length).toBe(count);
    step(s, 61);
    expect(s.units.length).toBe(count + 1);
    expect(s.units.at(-1)?.path.at(-1)).toEqual({ x: 13, z: 21 });
    while (s.units.filter((u) => u.side === 'player').length < 18)
      spawn(s, 'player', 'warden', { x: -30, z: 0 });
    s.gold.player = 500;
    expect(command(s, 'player', { type: 'recruit', kind: 'warden' })).toBe('Army limit reached.');
  });
  it('commander healing respects range, health caps, and cooldown', () => {
    const s = quiet(),
      hero = s.units[0];
    s.units[1].hp = 20;
    const far = s.units.find((u) => u.side === 'enemy')!;
    far.hp = 10;
    expect(command(s, 'player', { type: 'ability', id: hero.id })).toBeNull();
    expect(s.units[1].hp).toBe(90);
    expect(far.hp).toBe(10);
    expect(command(s, 'player', { type: 'ability', id: hero.id })).toBeTruthy();
    expect(hero.hp).toBe(STATS.commander.hp);
  });
  it('supply events are announced, bounded, available to either side and pay only once', () => {
    const s = quiet();
    s.tick = 450;
    runDirector(s);
    const event = s.director.events[0];
    expect(event.status).toBe('warning');
    expect(event.arrives - s.tick).toBe(180);
    spawn(s, 'enemy', 'warden', event.pos);
    s.tick = event.arrives;
    for (let i = 0; i < 52; i++) {
      runDirector(s);
      s.tick++;
    }
    expect(event.status).toBe('claimed');
    expect(event.claimant).toBe('enemy');
    const gold = s.gold.enemy;
    runDirector(s);
    expect(s.gold.enemy).toBe(gold);
    expect(s.director.budget).toBe(2);
  });
  it('threats change the queen’s actual plan and no provider is required', () => {
    const s = createState(1);
    command(s, 'player', { type: 'chat', text: 'I will attack Saltmere.' });
    step(s);
    expect(s.ai.target).toBe('saltmere');
    expect(s.units.some((u) => u.side === 'enemy' && u.orders.some((o) => o.pos.z > 15))).toBe(
      true,
    );
  });
  it('refuses malformed, unannounced or unfair event locations and records why', () => {
    const s = quiet();
    s.tick = 450;
    for (const pos of [
      { x: NaN, z: 0 },
      { x: 21, z: 12 },
      { x: -39, z: 0 },
      { x: Infinity, z: 0 },
    ])
      expect(proposeCache(s, pos)).toBe(false);
    expect(s.director.budget).toBe(3);
    expect(s.director.events).toHaveLength(0);
    expect(s.director.decisions.every((d) => d.status === 'rejected' && d.reason)).toBe(true);
    expect(proposeCache(s, { x: -10, z: 11 })).toBe(true);
    expect(proposeCache(s, { x: 10, z: -11 })).toBe(false);
    expect(s.director.budget).toBe(2);
  });
  it('finishes and stops the clock, rather than changing a completed result', () => {
    const s = quiet();
    command(s, 'player', { type: 'surrender' });
    const tick = s.tick;
    step(s, 600);
    expect(s.tick).toBe(tick);
    expect(s.winner).toBe('enemy');
    expect(command(s, 'player', { type: 'recruit', kind: 'warden' })).toBeTruthy();
  });
});

describe('kingdom economy', () => {
  it('joins a kingdom, annexes neutral industry and pays for one lasting development', () => {
    const s = quiet();
    s.timber.player = 100;
    expect(command(s, 'player', { type: 'envoy', site: 'elderfen' })).toBeNull();
    expect(s.gold.player).toBe(0);
    expect(s.sites.find((t) => t.id === 'reed-mill')?.owner).toBe('player');
    expect(command(s, 'player', { type: 'charter', site: 'elderfen', kind: 'foundry' })).toBeNull();
    const stone = s.stone.player;
    step(s, 10);
    expect(s.stone.player).toBeCloseTo(stone + 2.15);
    expect(
      command(s, 'player', { type: 'charter', site: 'elderfen', kind: 'market' }),
    ).toBeTruthy();
  });
  it('trades actual timber from the rival stockpile and rechecks the deal at acceptance', () => {
    const s = quiet();
    command(s, 'player', { type: 'chat', text: 'Sell me timber.' });
    const id = s.proposal!.id;
    s.timber.enemy = 5;
    expect(command(s, 'player', { type: 'accept', proposal: id })).toBeTruthy();
    s.timber.enemy = 20;
    expect(command(s, 'player', { type: 'accept', proposal: id })).toBeNull();
    expect([s.timber.player, s.timber.enemy, s.gold.player]).toEqual([50, 0, 115]);
  });
  it('transfers a named capital by treaty only after acceptance', () => {
    const s = quiet();
    s.gold.player = 200;
    for (const id of ['saltmere', 'highmere']) s.sites.find((t) => t.id === id)!.owner = 'enemy';
    command(s, 'player', { type: 'chat', text: 'Would you sell Saltmere?' });
    const city = s.sites.find((t) => t.id === 'saltmere')!;
    expect(city.owner).toBe('enemy');
    expect(command(s, 'player', { type: 'accept', proposal: s.proposal!.id })).toBeNull();
    expect(city.owner).toBe('player');
    expect(s.gold.player).toBe(20);
  });
  it('resets the victory clock when the majority is lost', () => {
    const s = quiet();
    const seats = s.sites.filter((t) => t.kind === 'seat');
    seats.slice(0, 3).forEach((t) => (t.owner = 'enemy'));
    step(s, 300);
    expect(s.score.enemy).toBeCloseTo(30);
    seats[0].owner = 'player';
    step(s, 1);
    expect(s.score.enemy).toBe(0);
  });
});

it('replays a local strategic alliance decision and charges the rival the same price', () => {
  const s = createState(23, { ai: false, director: false });
  const decision = { type: 'council', message: '', reply: '', action: 'envoy:highmere' } as const;
  expect(command(s, 'enemy', decision)).toBeNull();
  expect(s.gold.enemy).toBe(0);
  expect(s.sites.find((t) => t.id === 'highmere')?.owner).toBe('enemy');
  expect(command(s, 'enemy', decision)).toBeTruthy();
  expect(replay(exportReplay(s))).toEqual(s);
});

it('changes actual travel speed with Elderfen ownership and restores it when the capital is lost', () => {
  const s = quiet(),
    u = s.units[0];
  s.units = [u];
  u.x = -10;
  u.z = 0;
  const capital = s.sites.find((t) => t.id === 'elderfen')!;
  expect(command(s, 'player', { type: 'order', ids: [u.id], pos: { x: 20, z: 0 } })).toBeNull();
  step(s, 10);
  const ordinary = u.x + 10;
  capital.owner = 'player';
  const start = u.x;
  step(s, 10);
  expect(u.x - start).toBeCloseTo(ordinary * 1.18);
  capital.owner = 'enemy';
  const retaken = u.x;
  step(s, 10);
  expect(u.x - retaken).toBeCloseTo(ordinary);
});
