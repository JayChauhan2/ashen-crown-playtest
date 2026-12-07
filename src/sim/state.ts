import { newMemory, remember, territory, type MemoryEntry } from './royal-memory';
import { createCourts } from './courts';
import { capitals, district } from './kingdoms';
import { STATS } from './data';
import type { GameEvent, Kind, Owner, Pos, Side, SiteKind, State, Unit } from './types';
export function emit(s: State, event: Omit<GameEvent, 'id' | 'tick'>) {
  s.events.push({ ...event, id: s.nextId++, tick: s.tick });
  if (event.type === 'pact-broken' && event.side === 'player')
    remember(s, { kind: 'broken', audience: 'veyra', text: 'You broke the pact with Veyra.' });
  if (event.type === 'cache-claimed' && event.side === 'player' && event.pos)
    remember(s, {
      kind: 'supplies',
      audience: 'all',
      region: territory(event.pos),
      text: 'You claimed the contested supply cache.',
    });
  if (event.type === 'death' && event.pos)
    remember(s, {
      kind: 'casualty',
      audience: 'all',
      region: territory(event.pos),
      pos: event.pos,
      text:
        (event.side === 'player' ? 'One of your companies' : 'One of Veyra’s companies') +
        ' fell in ' +
        district(event.pos).name +
        '.',
    });
  if (event.type === 'end' && event.text)
    remember(s, { kind: 'battle', audience: 'all', text: event.text });
}
export function random(s: State) {
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
  return s.rng / 4294967296;
}
export function spawn(s: State, side: Side, kind: Kind, pos: Pos): Unit {
  const unit: Unit = {
    ...pos,
    id: `u${s.nextId++}`,
    side,
    kind,
    hp: STATS[kind].hp,
    maxHp: STATS[kind].hp,
    cooldown: 0,
    orders: [],
    path: [],
    attackTarget: null,
    facing: side === 'player' ? Math.PI / 2 : -Math.PI / 2,
    moving: false,
    lastHit: -100,
    abilityReady: 0,
  };
  s.units.push(unit);
  emit(s, { type: 'spawn', side, pos: { ...pos }, target: unit.id });
  return unit;
}
export function createState(
  seed = 7,
  options: Partial<State['options']> = {},
  prior: readonly MemoryEntry[] = [],
): State {
  const s: State = {
    version: 1,
    seed,
    rng: seed >>> 0,
    tick: 0,
    nextId: 1,
    units: [],
    sites: [],
    timber: { player: 30, enemy: 30 },
    stone: { player: 24, enemy: 24 },
    gold: { player: 150, enemy: 150 },
    score: { player: 0, enemy: 0 },
    spent: { player: 0, enemy: 0 },
    kills: { player: 0, enemy: 0 },
    losses: { player: 0, enemy: 0 },
    winner: null,
    events: [],
    journal: [],
    trust: 55,
    grievance: 0,
    pact: null,
    draft: null,
    courts: createCourts(),
    memory: newMemory(prior),
    agreements: [],
    proposal: null,
    truceReady: 0,
    ai: {
      target: 'glasscourt',
      nextPlan: 70,
      nextRecruit: 45,
      nextVoice: 350,
      focusUntil: 0,
      doctrine: 'Secure the seats',
    },
    director: { budget: 3, nextCheck: 450, events: [], decisions: [] },
    frames: [],
    model: {
      aggression: 0,
      diversity: 0,
      repetition: 0,
      spending: 0,
      diplomacy: 0,
      confidence: 0,
      state: 'exploring',
    },
    options: { ai: true, director: true, initialTrust: 55, initialGrievance: 0, ...options },
  };
  s.trust = Math.max(0, Math.min(100, s.options.initialTrust));
  s.grievance = Math.max(0, Math.min(100, s.options.initialGrievance));
  const site = (id: string, name: string, kind: SiteKind, owner: Owner, x: number, z: number) =>
    s.sites.push({
      id,
      name,
      kind,
      owner,
      x,
      z,
      hp: kind === 'keep' ? 1800 : 500,
      maxHp: kind === 'keep' ? 1800 : 500,
      capture: 0,
      capturing: null,
      queue: [],
      training: 0,
      rally: { x: x + (owner === 'player' ? 5 : -5), z },
    });
  site('dawn', 'Dawn Keep', 'keep', 'player', -35, 12);
  site('dusk', 'Dusk Keep', 'keep', 'enemy', 34, -13);
  site('west-mine', 'West Mine', 'mine', 'player', -27, 20);
  site('east-mine', 'East Mine', 'mine', 'enemy', 27, -20);
  site('west-forge', 'West Forge', 'forge', 'neutral', -21, -16);
  site('east-forge', 'East Forge', 'forge', 'neutral', 21, 16);
  for (const capital of capitals)
    site(capital.id, capital.name, 'seat', 'neutral', capital.x, capital.z);
  site('pine-mill', 'Pine mill', 'mill', 'player', -42, 5);
  site('fir-mill', 'Fir mill', 'mill', 'enemy', 42, -5);
  site('chalk-pit', 'Chalk pit', 'quarry', 'player', -42, 22);
  site('slate-pit', 'Slate pit', 'quarry', 'enemy', 42, -22);
  site('reed-mill', 'Reed mill', 'mill', 'neutral', -21, -26);
  site('salt-pit', 'Salt pit', 'quarry', 'neutral', 26, 26);
  site('glass-pit', 'Glass pit', 'quarry', 'neutral', 5, 9);
  site('elm-mill', 'Elm mill', 'mill', 'neutral', -7, 9);
  site('amber-mine', 'Amber mine', 'mine', 'neutral', 8, -20);
  site('iron-mine', 'Iron mine', 'mine', 'neutral', -10, 23);
  for (const side of ['player', 'enemy'] as const) {
    const x = side === 'player' ? -31 : 31;
    spawn(s, side, 'commander', { x, z: 0 });
    spawn(s, side, 'warden', { x, z: -5 });
    spawn(s, side, 'warden', { x, z: 5 });
    spawn(s, side, 'kiln', { x: x + (side === 'player' ? -3 : 3), z: 0 });
  }
  emit(s, {
    type: 'speech',
    side: 'enemy',
    text:
      s.trust < 35
        ? 'I remember your broken word. This time, peace will have a price.'
        : 'Five kingdoms draw their borders here. Which will stand with you?',
  });
  return s;
}
