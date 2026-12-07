import { clamp, distance } from './data';
import { district } from './kingdoms';
import type { Audience, Region, Ruler } from './courts';
import type { Pos, State } from './types';

export const monarchs: readonly Ruler[] = [
  'veyra',
  'redreach',
  'elderfen',
  'glasscourt',
  'saltmere',
  'highmere',
];
export type Impression = { tone: 'threat' | 'goodwill' | 'neutral'; toward: Audience };
type Deed =
  | 'letter'
  | 'move'
  | 'attack'
  | 'recruit'
  | 'rally'
  | 'heal'
  | 'camp'
  | 'build'
  | 'alliance'
  | 'capture'
  | 'sign'
  | 'decline'
  | 'kept'
  | 'broken'
  | 'battle'
  | 'supplies'
  | 'casualty';
export type MemoryEntry = {
  tick: number;
  kind: Deed;
  audience: Audience;
  text: string;
  region?: Region;
  pos?: Pos;
  units?: string[];
  queued?: boolean;
  raid?: boolean;
  target?: string;
  impression?: Impression;
};
export type NewMemory = Omit<MemoryEntry, 'tick'>;
type Opinion = {
  regard: number;
  reason: string;
  lastFavorable: number;
  lastAdverse: number;
  orders: number;
  attacks: number;
  treaties: number;
  breaches: number;
  lastTone: string;
  conquests: number;
  alliances: number;
  construction: number;
  recruitments: number;
  fronts: Partial<Record<Region, number>>;
};
export type RoyalMemory = {
  notes: MemoryEntry[];
  prior: number;
  opinions: Record<Ruler, Opinion>;
  // Distinguish repeated clicks from separate incursions within a battle.
  lastPressure: Partial<Record<Region, number>>;
};
export function newMemory(prior: readonly MemoryEntry[] = []): RoyalMemory {
  const opinions = Object.fromEntries(
    monarchs.map((id) => [
      id,
      {
        regard: 0,
        reason: '',
        lastFavorable: -1,
        lastAdverse: -1,
        conquests: 0,
        alliances: 0,
        construction: 0,
        recruitments: 0,
        orders: 0,
        attacks: 0,
        treaties: 0,
        breaches: 0,
        lastTone: '',
        fronts: {},
      },
    ]),
  ) as Record<Ruler, Opinion>;
  const book: RoyalMemory = { notes: [], prior: prior.length, opinions, lastPressure: {} };
  for (const note of prior) absorb(book, note);
  return book;
}
export function territory(pos: Pos) {
  return district(pos).id as Region;
}
export function remember(s: State, entry: NewMemory) {
  if (s.options.legacyMemory) return;
  absorb(s.memory, { ...entry, tick: s.tick });
}
function absorb(book: RoyalMemory, e: MemoryEntry) {
  book.notes.push(e);
  // A recorded attack names its front only once per raid for tactical weighting.
  for (const id of monarchs) {
    if (e.audience !== 'all' && e.audience !== id) continue;
    const p = book.opinions[id],
      home = e.region === id;
    let effect = 0;
    switch (e.kind) {
      case 'move':
        p.orders++;
        break;
      case 'attack':
        p.orders++;
        p.attacks++;
        if (e.region && e.raid) {
          p.fronts[e.region] = (p.fronts[e.region] ?? 0) + 1;
          if (home) effect = -2;
        }
        break;
      case 'recruit':
        p.recruitments++;
        break;
      case 'camp':
        p.construction++;
        break;
      case 'capture':
        p.conquests++;
        effect = home ? -12 : id === 'veyra' ? -2 : 0;
        break;
      case 'alliance':
        p.alliances++;
        effect = home ? 9 : id === 'veyra' ? -1 : 1;
        break;
      case 'build':
        p.construction++;
        effect = home ? 4 : 0;
        break;
      case 'heal':
        effect = home && id === 'saltmere' ? 2 : 0;
        break;
      case 'sign':
        p.treaties++;
        effect = 2;
        break;
      case 'kept':
        effect = 5;
        break;
      case 'broken':
        p.breaches++;
        effect = -16;
        break;
      case 'letter': {
        const reaction = e.impression;
        if (
          reaction &&
          reaction.tone !== 'neutral' &&
          (reaction.toward === id || reaction.toward === 'all')
        ) {
          const key = reaction.tone + ' ' + e.text.trim().toLowerCase();
          if (p.lastTone !== key) effect = reaction.tone === 'threat' ? -12 : 2;
          p.lastTone = key;
        }
        break;
      }
    }
    if (effect) {
      if (effect < 0) p.lastAdverse = book.notes.length - 1;
      else p.lastFavorable = book.notes.length - 1;
      p.regard = clamp(p.regard + effect, -35, 26);
      p.reason =
        e.kind === 'letter'
          ? effect < 0
            ? 'remembers your threat'
            : 'remembers your goodwill'
          : e.text;
    }
  }
}
export function rememberOrder(
  s: State,
  ids: string[],
  pos: Pos,
  attack: boolean,
  queue: boolean,
  target?: string,
) {
  if (s.options.legacyMemory || !ids.length) return;
  const region = territory(pos),
    last = s.memory.lastPressure[region];
  const raid = attack && (last === undefined || s.tick - last >= 60);
  if (raid) s.memory.lastPressure[region] = s.tick;
  const nearest = s.sites.reduce((a, b) => (distance(a, pos) < distance(b, pos) ? a : b));
  const place = distance(nearest, pos) < 8 ? nearest.name : district(pos).name;
  remember(s, {
    kind: attack ? 'attack' : 'move',
    audience: 'all',
    region,
    units: ids,
    pos: { x: pos.x, z: pos.z },
    queued: queue,
    // A raid is recorded separately from its optional explicit attack target.
    ...(target ? { target } : {}),
    raid,
    text: `Ordered ${ids.length} ${ids.length === 1 ? 'company' : 'companies'} to ${attack ? 'attack-move' : 'march'} toward ${place}.`,
  });
}
const stop = new Set(
  'what when where which whose did was were that have your about with will could would should told said remember recall player court from they this there the and for you our how who any can'.split(
    ' ',
  ),
);
const words = (s: string) =>
  new Set((s.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => w.length > 2 && !stop.has(w)));
export function recollection(
  s: State,
  id: Ruler,
  question: string,
  publicOnly = false,
  lettersOnly = false,
) {
  const book = s.memory,
    p = book.opinions[id],
    query = words(question);
  const limit = publicOnly ? 2 : 5;
  const candidates: { index: number; score: number }[] = [];
  for (const [i, e] of book.notes.entries()) {
    if (e.audience !== 'all' && (publicOnly || e.audience !== id)) continue;
    if (lettersOnly && e.kind !== 'letter') continue;
    const tokens = words(
      e.kind + ' ' + (e.impression?.tone ?? '') + ' ' + (e.region ?? '') + ' ' + e.text,
    );
    let matches = 0;
    for (const token of query) if (tokens.has(token)) matches++;
    const score =
      matches * 12 +
      (e.audience === id ? 2 : 0) +
      (['kept', 'broken', 'sign', 'letter', 'capture', 'alliance'].includes(e.kind) ? 2 : 0) +
      (e.region === id ? 1 : 0) +
      i / (book.notes.length + 1);
    // Keep only the strongest distinct matches, even after years of orders.
    if (candidates.length === limit && candidates[limit - 1].score >= score) continue;
    const duplicate = candidates.findIndex((c) => book.notes[c.index].text === e.text);
    if (duplicate >= 0) {
      if (candidates[duplicate].score >= score) continue;
      candidates.splice(duplicate, 1);
    }
    const before = candidates.findIndex((c) => c.score < score);
    candidates.splice(before < 0 ? candidates.length : before, 0, { index: i, score });
    if (candidates.length > limit) candidates.pop();
  }
  const evidence = candidates.map(({ index }) => {
    const e = book.notes[index];
    return {
      battle: index < book.prior ? 'earlier' : 'current',
      seconds: Math.floor(e.tick / 10),
      source: e.kind === 'letter' ? 'player wrote' : 'observed',
      ...(e.impression ? { tone: e.impression.tone } : {}),
      ...(e.pos ? { destination: [Math.round(e.pos.x), Math.round(e.pos.z)] } : {}),
      text: e.text.slice(0, publicOnly ? 180 : 800),
    };
  });
  return {
    ordersSeen: p.orders,
    attackOrders: p.attacks,
    sitesTaken: p.conquests,
    peacefulAlliances: p.alliances,
    buildings: p.construction,
    recruitments: p.recruitments,
    frequentAttackDistricts: p.fronts,
    ...(publicOnly
      ? {}
      : { treatiesSigned: p.treaties, brokenObligations: p.breaches, reason: p.reason }),
    evidence,
  };
}

export function rememberLetter(
  s: State,
  audience: Audience,
  message: string,
  impression?: Impression,
) {
  const tone =
    impression &&
    ['neutral', 'goodwill', 'threat'].includes(impression.tone) &&
    (audience === 'all'
      ? impression.toward === 'all' || monarchs.includes(impression.toward)
      : impression.toward === audience)
      ? impression
      : undefined;
  remember(s, {
    kind: 'letter',
    audience,
    text: message.slice(0, 800),
    ...(tone ? { impression: { ...tone } } : {}),
  });
}

export function explainStanding(s: State, id: Ruler) {
  const profile = s.memory.opinions[id];
  const adverse = profile.regard < 0;
  const index = adverse ? profile.lastAdverse : profile.lastFavorable;
  const note = s.memory.notes[index];
  if (!note) {
    if (id === 'veyra' && (s.trust < 35 || s.grievance >= 30))
      return 'I still have misgivings from our earlier dealings.';
    return 'I’m reserving judgment. We have little history to go on.';
  }
  if (note.kind === 'letter')
    return (
      (adverse ? 'I took this as a threat.' : 'I appreciated your words.') +
      ' You wrote, “' +
      note.text +
      '”'
    );
  return (adverse ? 'I have reason to be wary. ' : 'You have earned some trust. ') + note.text;
}
