import { expect, it } from 'vitest';
import { createState } from '../src/sim/state';
import { command, replay, exportReplay, step } from '../src/sim/engine';
import { bargain, type Region, type CourtTerm } from '../src/sim/courts';
import { monarchs, recollection } from '../src/sim/royal-memory';
import { rivalOrders } from '../src/ai/rival';
import type { State } from '../src/sim/types';

const fresh = () => createState(17, { ai: false, director: false });
const tell = (
  s: State,
  id: Region | 'all',
  message: string,
  tone: 'neutral' | 'threat' = 'neutral',
  toward: Region | 'all' = id,
) =>
  command(s, 'enemy', {
    type: 'court-letter',
    audience: id,
    message,
    impression: { tone, toward },
    terms: [],
    withdraw: false,
    replies: (id === 'all' ? monarchs : [id]).map((speaker) => ({
      speaker,
      reply: 'I heard you.',
    })),
  });

it('remembers exact old words, distinct audiences and different opinions of the same public letter', () => {
  const s = fresh();
  tell(s, 'elderfen', 'Our lighthouse is called Brindlewake.');
  for (let n = 0; n < 35; n++) tell(s, 'elderfen', 'Dispatch number ' + n);
  tell(s, 'all', 'Oran, I will tear down your walls.', 'threat', 'redreach');
  const later = createState(30, {}, s.memory.notes);
  expect(
    recollection(later, 'elderfen', 'What is the lighthouse called?').evidence[0],
  ).toMatchObject({
    text: 'Our lighthouse is called Brindlewake.',
    battle: 'earlier',
    source: 'player wrote',
  });
  for (const id of monarchs) {
    if (id !== 'elderfen')
      expect(JSON.stringify(recollection(later, id, 'lighthouse'))).not.toContain('Brindlewake');
    expect(JSON.stringify(recollection(later, id, 'lighthouse', true))).not.toContain(
      'Brindlewake',
    );
    expect(later.memory.opinions[id].regard).toBe(id === 'redreach' ? -12 : 0);
  }
  expect(replay(JSON.parse(JSON.stringify(exportReplay(later))))).toEqual(later);
});

it('records every accepted move including queued waypoints; protects against repeated clicks counting as separate raids', () => {
  const s = fresh(),
    u = s.units[0],
    pos = { x: -12, z: -19 };
  expect(command(s, 'player', { type: 'order', ids: ['missing'], pos })).toBeTruthy();
  for (let i = 0; i < 12; i++)
    command(s, 'player', { type: 'order', ids: [u.id], pos, attack: true });
  command(s, 'player', { type: 'order', ids: [u.id], pos: { x: -10, z: -17 }, queue: true });
  expect(s.memory.notes).toHaveLength(13);
  expect(s.memory.notes.at(-1)).toMatchObject({
    units: [u.id],
    kind: 'move',
    pos: { x: -10, z: -17 },
    queued: true,
  });
  expect(s.memory.opinions.veyra).toMatchObject({
    orders: 13,
    attacks: 12,
    fronts: { elderfen: 1 },
  });
  expect(s.memory.opinions.elderfen.regard).toBeLessThan(s.memory.opinions.saltmere.regard);
  step(s, 60);
  command(s, 'player', { type: 'order', ids: [u.id], pos, attack: true });
  expect(s.memory.opinions.veyra.fronts.elderfen).toBe(2);
  expect(replay(exportReplay(s))).toEqual(s);
});

it('changes diplomatic prices and military plans on an otherwise identical board', () => {
  const old = fresh(),
    u = old.units[0];
  tell(old, 'glasscourt', 'I will burn your court.', 'threat');
  tell(old, 'glasscourt', 'Your city will fall to my army.', 'threat');
  for (let i = 0; i < 4; i++) {
    command(old, 'player', { type: 'order', ids: [u.id], attack: true, pos: { x: 3, z: -2 } });
    step(old, 61);
  }
  const veteran = createState(17, {}, old.memory.notes),
    unknown = createState(17);
  const trade: CourtTerm[] = [
    { op: 'pay', from: 'player', item: 'gold', amount: 64 },
    { op: 'transfer', from: 'enemy', item: 'kiln', amount: 1 },
  ];
  expect(bargain(unknown, 'glasscourt', trade)).toBeUndefined();
  expect(bargain(veteran, 'glasscourt', trade)?.terms).not.toEqual(trade);
  expect(command(veteran, 'player', { type: 'envoy', site: 'glasscourt' })).toMatch(/privately/);
  for (const state of [unknown, veteran])
    state.units = state.units.filter((u) => u.kind !== 'kiln' || u.side !== 'enemy');
  expect(rivalOrders(unknown)).toContainEqual({ type: 'recruit', kind: 'moth' });
  expect(rivalOrders(veteran)).toContainEqual({ type: 'recruit', kind: 'kiln' });
});

it('distinguishes a failed delivery from a letter that merely promises payment', () => {
  const s = fresh();
  command(s, 'enemy', {
    type: 'letter',
    message: 'I promise you 140 gold in 2 seconds.',
    reply: 'Seal it.',
    withdraw: false,
    terms: [{ op: 'pay', from: 'player', item: 'gold', amount: 140, after: 2 }],
  });
  command(s, 'player', { type: 'sign', id: s.draft!.id });
  command(s, 'player', { type: 'recruit', kind: 'kiln' });
  step(s, 21);
  expect(s.memory.opinions.veyra.breaches).toBe(1);
  expect(recollection(s, 'veyra', 'failed delivery').evidence[0].text).toContain('140 gold');
  expect(s.memory.opinions.elderfen.breaches).toBe(0);
  expect(replay(exportReplay(s))).toEqual(s);
});
