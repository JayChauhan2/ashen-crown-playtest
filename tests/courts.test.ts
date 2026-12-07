import { expect, it } from 'vitest';
import { createState, spawn } from '../src/sim/state';
import { command, exportReplay, replay, step } from '../src/sim/engine';
import {
  bargain,
  courtStatus,
  exchange,
  visibleLetter,
  type CourtTerm,
  type Region,
} from '../src/sim/courts';
import { ARMY_CAP } from '../src/sim/data';
import type { Term } from '../src/sim/treaties';
import type { State } from '../src/sim/types';

const match = () => createState(17, { ai: false, director: false });
const swap: Term[] = [
  { op: 'transfer', from: 'enemy', item: 'kiln', amount: 1 },
  { op: 'transfer', from: 'player', item: 'warden', amount: 1 },
  { op: 'pay', from: 'player', item: 'gold', amount: 10 },
];
const propose = (s: State, terms: Term[]) =>
  command(s, 'enemy', {
    type: 'letter',
    message: 'Exchange?',
    reply: 'Agreed.',
    terms,
    withdraw: false,
  });
const letter = (s: State, audience: Region, terms: CourtTerm[]) =>
  command(s, 'enemy', {
    type: 'court-letter',
    audience,
    message: 'Private letter to ' + audience,
    replies: [{ speaker: audience, reply: 'Here are my terms.' }],
    terms,
    withdraw: false,
  });

it('swaps real survivors between full armies, clears hostile orders and preserves damage', () => {
  const s = match();
  for (const side of ['player', 'enemy'] as const) {
    while (s.units.filter((u) => u.side === side).length < ARMY_CAP - 1)
      spawn(s, side, 'moth', { x: 0, z: 0 });
    s.sites.find((t) => t.kind === 'keep' && t.owner === side)!.queue.push('kiln');
  }
  const crew = s.units.find((u) => u.kind === 'kiln' && u.side === 'enemy')!;
  const observer = s.units.find((u) => u.kind === 'commander' && u.side === 'player')!;
  crew.hp = 72;
  observer.attackTarget = crew.id;
  observer.orders = [{ type: 'attack', pos: crew, target: crew.id }];
  propose(s, swap);
  const id = s.draft!.id;
  expect(command(s, 'player', { type: 'sign', id })).toBeNull();
  expect(crew).toMatchObject({ side: 'player', hp: 72, orders: [] });
  expect(observer.orders).toHaveLength(0);
  expect(observer.attackTarget).toBeNull();
  expect(s.units).toHaveLength(2 * (ARMY_CAP - 1));
  expect(command(s, 'player', { type: 'sign', id })).toBeTruthy();
  expect(
    exchange(s, 'veyra', [{ op: 'transfer', from: 'enemy', item: 'warden', amount: 1 }]),
  ).toMatch(/limit/);
});

it('rejects double-selling, stale troops and commanders without collecting payment', () => {
  const s = match();
  expect(exchange(s, 'veyra', [swap[0], swap[0]])).toMatch(/too few/);
  expect(exchange(s, 'veyra', [{ ...swap[0], item: 'commander' }])).toMatch(/Commander/);
  propose(s, swap);
  const id = s.draft!.id;
  s.units = s.units.filter((u) => !(u.kind === 'kiln' && u.side === 'enemy'));
  expect(command(s, 'player', { type: 'sign', id })).toMatch(/too few/);
  expect(s.gold.player).toBe(150);
});

it('remembers distinct audiences and delivers only from the signing court, including on replay', () => {
  const s = match();
  const terms: CourtTerm[] = [
    { op: 'pay', from: 'player', item: 'gold', amount: 105 },
    { op: 'transfer', from: 'enemy', item: 'moth', amount: 1 },
  ];
  letter(s, 'elderfen', terms);
  letter(s, 'highmere', terms);
  const id = s.courts.elderfen.draft!.id,
    unit = s.courts.elderfen.reserves[0];
  command(s, 'enemy', {
    type: 'court-letter',
    audience: 'all',
    message: 'Who needs ore?',
    replies: (['veyra', 'redreach', 'elderfen', 'glasscourt', 'saltmere', 'highmere'] as const).map(
      (speaker) => ({ speaker, reply: 'My smiths.' }),
    ),
    terms: [],
    withdraw: false,
  });
  expect(s.events.filter((e) => visibleLetter(e, 'highmere')).map((e) => e.text)).not.toContain(
    'Private letter to elderfen',
  );
  expect(s.events.filter((e) => visibleLetter(e, 'highmere')).map((e) => e.text)).toContain(
    'Who needs ore?',
  );
  expect(command(s, 'player', { type: 'court-sign', audience: 'highmere', id })).toMatch(/expired/);
  expect(command(s, 'player', { type: 'court-sign', audience: 'elderfen', id })).toBeNull();
  expect(s.gold.player).toBe(45);
  expect(s.units).toContain(unit);
  expect(unit.side).toBe('player');
  expect(s.courts.elderfen.reserves).toHaveLength(2);
  expect(s.courts.highmere.reserves).toHaveLength(3);
  expect(replay(exportReplay(s))).toEqual(s);
});

it('holds back the last defenders under pressure and prices the same forces differently', () => {
  const s = match(),
    terms: Term[] = [
      { op: 'transfer', from: 'enemy', item: 'warden', amount: 2 },
      { op: 'pay', from: 'player', item: 'gold', amount: 90 },
    ];
  expect(bargain(s, 'veyra', terms)).toBeUndefined();
  const home = s.sites.find((t) => t.id === 'dusk')!;
  s.units[0].x = home.x;
  s.units[0].z = home.z;
  expect(courtStatus(s, 'veyra').mood).toBe('Anxious');
  expect(bargain(s, 'veyra', terms)?.terms).toHaveLength(0);
  s.units[0].x = -31;
  s.units[0].z = 0;
  s.grievance = 45;
  expect(courtStatus(s, 'veyra').mood).toBe('Resentful');
  expect(bargain(s, 'veyra', terms)?.terms.at(-1)?.amount).toBeGreaterThan(90);
});
it('checks private accession against the map at signature and expires unsigned drafts', () => {
  const s = match();
  const terms: CourtTerm[] = [
    { op: 'join', from: 'enemy', item: 'elderfen', amount: 1 },
    { op: 'pay', from: 'player', item: 'gold', amount: 150 },
    { op: 'pay', from: 'player', item: 'timber', amount: 20 },
  ];
  letter(s, 'elderfen', terms);
  const draft = s.courts.elderfen.draft!;
  const seat = s.sites.find((t) => t.id === 'elderfen')!;
  seat.capture = 1;
  expect(command(s, 'player', { type: 'court-sign', id: draft.id, audience: 'elderfen' })).toMatch(
    /peace/,
  );
  expect(s.gold.player).toBe(150);
  seat.capture = 0;
  expect(
    command(s, 'player', { type: 'court-sign', id: draft.id, audience: 'elderfen' }),
  ).toBeNull();
  expect(seat.owner).toBe('player');
  expect(s.gold.player).toBe(0);
  letter(s, 'glasscourt', [{ op: 'pay', from: 'player', item: 'stone', amount: 3 }]);
  step(s, 900);
  expect(s.courts.glasscourt.draft).toBeNull();
});
