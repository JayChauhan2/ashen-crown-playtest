import { accessionError } from './accession';
import { annex } from './kingdoms';
import { ARMY_CAP, distance, STATS } from './data';
import type { Draft, Term } from './treaties';
import type { State, Unit, Side, GameEvent, Kind } from './types';

export const rulers = {
  veyra: {
    name: 'Queen Veyra',
    realm: 'Dusk Keep',
    voice: 'Veteran sovereign. She needs a majority of capitals and a surviving field army.',
  },
  redreach: {
    name: 'Emperor Oran',
    realm: 'Redreach',
    voice: 'Former siege engineer. Blunt about shortages of stone.',
  },
  elderfen: {
    name: 'Queen Ilyen',
    realm: 'Elderfen',
    voice: 'Patient forester. Her scouts patrol the timber roads.',
  },
  glasscourt: {
    name: 'Empress Sava',
    realm: 'Glasscourt',
    voice: 'Glassmaker and proud patron. She depends on kiln crews to keep the glassworks open.',
  },
  saltmere: {
    name: 'King Marek',
    realm: 'Saltmere',
    voice: 'Former field surgeon. His infirmaries need stone walls and guards.',
  },
  highmere: {
    name: 'Empress Taren',
    realm: 'Highmere',
    voice: 'Former cavalry tutor. Her academy needs timber and fast companies.',
  },
} as const;
export type Ruler = keyof typeof rulers;
export type Region = Exclude<Ruler, 'veyra'>;
export type Audience = Ruler | 'all';
export const regions = Object.keys(rulers).filter((id): id is Region => id !== 'veyra');
const goods = ['gold', 'timber', 'stone'] as const;
type Good = (typeof goods)[number];
export type CourtTerm =
  | Term
  | {
      op: 'join';
      from: 'enemy';
      item: Region;
      amount: 1;
      after?: 0;
      every?: 0;
      times?: 1;
      whenOwned?: undefined;
    };
export type CourtDraft = Omit<Draft, 'terms'> & { terms: CourtTerm[] };
export type Court = {
  stock: Record<Good, number>;
  reserves: Unit[];
  relations: number;
  draft: CourtDraft | null;
};
const specialties: Record<Region, Exclude<Kind, 'commander'>> = {
  redreach: 'warden',
  elderfen: 'moth',
  glasscourt: 'kiln',
  saltmere: 'warden',
  highmere: 'moth',
};
export function createCourts(): Record<Region, Court> {
  return Object.fromEntries(
    regions.map((id, i) => {
      const reserves = ([specialties[id], specialties[id], 'warden'] as const).map(
        (kind, j): Unit => ({
          id: 'g' + (i * 10 + j + 1),
          side: 'enemy',
          kind,
          x: 0,
          z: 0,
          hp: STATS[kind].hp,
          maxHp: STATS[kind].hp,
          cooldown: 0,
          orders: [],
          path: [],
          attackTarget: null,
          facing: 0,
          moving: false,
          lastHit: -100,
          abilityReady: 0,
        }),
      );
      return [
        id,
        {
          stock: {
            gold: 85 + i * 9,
            timber: id === 'elderfen' ? 60 : 25,
            stone: id === 'redreach' ? 60 : 25,
          },
          reserves,
          relations: 50,
          draft: null,
        },
      ];
    }),
  ) as Record<Region, Court>;
}
export function visibleLetter(e: GameEvent, ruler: Audience) {
  return (
    (e.type === 'speech' || e.type === 'terms') &&
    ((e.audience ?? 'veyra') === ruler || e.audience === 'all')
  );
}
export function courtStatus(s: State, id: Ruler) {
  const seat = s.sites.find((t) => t.id === (id === 'veyra' ? 'dusk' : id))!;
  const force = (side: Side) =>
    s.units.filter((u) => u.side === side).reduce((sum, u) => sum + u.hp / u.maxHp, 0);
  const seats = (side: Side) => s.sites.filter((t) => t.kind === 'seat' && t.owner === side).length;
  const playerSeats = seats('player'),
    enemySeats = seats('enemy');
  const opinion = s.memory.opinions[id];
  const trust = (id === 'veyra' ? s.trust : s.courts[id].relations) + opinion.regard;
  const besieged =
    seat.capture > 0 ||
    seat.hp < seat.maxHp * 0.65 ||
    s.units.some((u) => u.side !== seat.owner && distance(u, seat) < 8);
  const behind =
    id === 'veyra' && (force('player') > force('enemy') * 1.45 || playerSeats >= enemySeats + 2);
  const ahead =
    id === 'veyra' && (force('enemy') > force('player') * 1.45 || enemySeats >= playerSeats + 2);
  const mood =
    (id === 'veyra' && s.grievance >= 30) || trust < 35
      ? 'Resentful'
      : besieged || behind
        ? 'Anxious'
        : ahead
          ? 'Confident'
          : trust >= 60 || (id !== 'veyra' && seat.owner === 'player' && opinion.regard >= 0)
            ? 'Friendly'
            : 'Watchful';
  const reason =
    mood === 'Resentful'
      ? opinion.regard < 0
        ? opinion.reason
        : 'remembers broken promises'
      : besieged
        ? 'the capital is under pressure'
        : behind
          ? 'losing ground or outnumbered'
          : ahead
            ? 'holds the advantage'
            : mood === 'Friendly'
              ? opinion.regard > 0
                ? opinion.reason
                : 'values your alliance'
              : 'protecting the home garrison';
  return {
    mood,
    reason,
    besieged,
    behind,
    allegiance: seat.owner,
    playerStrength: Math.round(force('player') * 10) / 10,
    enemyStrength: Math.round(force('enemy') * 10) / 10,
    playerSeats,
    enemySeats,
    playerScore: s.score.player,
    enemyScore: s.score.enemy,
    losses: s.losses,
  };
}
export function holdings(s: State, id: Ruler, side: Side) {
  const regional = id !== 'veyra' && side === 'enemy' ? s.courts[id] : null;
  const army = regional?.reserves ?? s.units.filter((u) => u.side === side);
  return {
    goods: Object.fromEntries(
      goods.map((g) => [g, Math.floor(regional ? regional.stock[g] : s[g][side])]),
    ),
    companies: Object.fromEntries(
      Object.keys(STATS).map((k) => [k, army.filter((u) => u.kind === k && u.hp > 0).length]),
    ),
  };
}
// Build both lists from the pre-deal armies so a full army can swap, and one company cannot be offered twice.
export function exchange(s: State, id: Ruler, terms: CourtTerm[], apply = false): string | null {
  const regional = id === 'veyra' ? null : s.courts[id];
  const moves: { u: Unit; from: Side }[] = [];
  const paid = {
    player: { gold: 0, timber: 0, stone: 0 },
    enemy: { gold: 0, timber: 0, stone: 0 },
  };
  let accession = false;
  for (const t of terms) {
    if (
      !t ||
      !['player', 'enemy'].includes(t.from) ||
      !Number.isSafeInteger(t.amount) ||
      t.amount < 1 ||
      t.amount > 999
    )
      return 'One of the clauses is incomplete.';
    if (t.op !== 'transfer' && !regional) continue;
    if (t.after || t.every || (t.times ?? 1) !== 1 || t.whenOwned)
      return 'These goods and companies must change hands at signing.';
    if (t.op === 'join') {
      if (!regional || accession || t.item !== id || t.from !== 'enemy' || t.amount !== 1)
        return 'Only this ruler can pledge their capital.';
      const issue = accessionError(
        s,
        'player',
        s.sites.find((v) => v.id === id)!,
        true,
      );
      if (issue) return issue;
      accession = true;
      continue;
    }
    if (t.op === 'pay' && goods.includes(t.item as Good)) {
      paid[t.from][t.item as Good] += t.amount;
      continue;
    }
    if (t.op !== 'transfer' || !['warden', 'kiln', 'moth'].includes(t.item))
      return 'Offer gold, timber, stone or a field company. Commanders keep their own banners.';
    const pool =
      regional && t.from === 'enemy' ? regional.reserves : s.units.filter((u) => u.side === t.from);
    const units = pool
      .filter((u) => u.hp > 0 && u.kind === t.item && !moves.some((m) => m.u === u))
      .slice(0, t.amount);
    if (units.length !== t.amount)
      return (
        (t.from === 'player' ? 'You have' : rulers[id].name + ' has') +
        ' too few ' +
        STATS[t.item as Kind].name +
        ' companies for that exchange.'
      );
    moves.push(...units.map((u) => ({ u, from: t.from })));
  }
  for (const side of ['enemy', 'player'] as const) {
    const outgoing = moves.filter((m) => m.from === side).length;
    const before =
      regional && side === 'enemy'
        ? regional.reserves.length
        : s.units.filter((u) => u.side === side).length +
          (s.sites.find((t) => t.kind === 'keep' && t.owner === side)?.queue.length ?? 0);
    if (before + moves.length - 2 * outgoing > ARMY_CAP)
      return 'The exchange would exceed the army limit, including queued recruits.';
    for (const g of goods)
      if (paid[side][g] > (regional && side === 'enemy' ? regional.stock[g] : s[g][side]))
        return (
          (side === 'player' ? 'You lack' : rulers[id].name + ' lacks') +
          ' enough ' +
          g +
          ' to sign.'
        );
  }
  if (!apply) return null;
  if (regional)
    for (const g of goods) {
      s[g].player += paid.enemy[g] - paid.player[g];
      regional.stock[g] += paid.player[g] - paid.enemy[g];
    }
  if (accession) {
    const seat = s.sites.find((t) => t.id === id)!;
    seat.owner = 'player';
    annex(seat, s.sites);
  }
  if (regional) s.spent.player += paid.player.gold;
  for (const { u, from } of moves) {
    const to = from === 'player' ? 'enemy' : 'player';
    u.side = to;
    u.orders = [];
    u.path = [];
    u.attackTarget = null;
    u.moving = false;
    if (regional && from === 'player') {
      s.units = s.units.filter((v) => v !== u);
      regional.reserves.push(u);
      continue;
    }
    if (regional) {
      regional.reserves = regional.reserves.filter((v) => v !== u);
      s.units.push(u);
    }
    const home = s.sites.find((t) => t.kind === 'keep' && t.owner === to)!;
    u.x = home.x + (to === 'player' ? 3 : -3);
    u.z = home.z + ((moves.findIndex((m) => m.u === u) % 5) - 2);
  }
  if (moves.length)
    for (const u of s.units) {
      const invalid = (target?: string | null) =>
        moves.some((m) => m.u.id === target && (m.u.side === u.side || !s.units.includes(m.u)));
      if (invalid(u.attackTarget)) u.attackTarget = null;
      if (u.orders.some((o) => invalid(o.target))) {
        u.orders = u.orders.filter((o) => !invalid(o.target));
        u.path = [];
      }
    }
  return null;
}
export function bargain<T extends CourtTerm>(
  s: State,
  id: Ruler,
  terms: T[],
): { terms: (T | Term)[]; reply: string } | undefined {
  const { mood, besieged, behind } = courtStatus(s, id);
  const factor =
    mood === 'Friendly'
      ? 0.8
      : mood === 'Confident' || mood === 'Resentful'
        ? 1.35
        : mood === 'Anxious'
          ? 1.2
          : 1;
  let offered = 0,
    requested = 0,
    leaving = 0,
    joining = 0;
  for (const t of terms) {
    if (t.op === 'join') {
      requested += 170;
      continue;
    }
    if (t.op !== 'transfer' && t.op !== 'pay') continue;
    let price =
      t.op === 'transfer'
        ? STATS[t.item as Kind].cost * (id !== 'veyra' && t.item === specialties[id] ? 1.15 : 1)
        : 1;
    if (t.op === 'transfer' && t.from === 'enemy' && mood === 'Anxious') price *= 1.25;
    if (t.from === 'enemy') {
      requested += price * t.amount;
      if (t.op === 'transfer') leaving += t.amount;
    } else {
      offered += price * t.amount;
      if (t.op === 'transfer') joining += t.amount;
    }
  }
  const reserves =
    id === 'veyra'
      ? s.units.filter((u) => u.side === 'enemy' && u.kind !== 'commander').length
      : s.courts[id].reserves.length;
  if (leaving && reserves - leaving + joining < (besieged || behind ? 2 : 1))
    return {
      terms: [],
      reply: 'I need those companies here. Offer a replacement and we can talk.',
    };
  if (
    !leaving &&
    id === 'veyra' &&
    (!requested || terms.some((t) => !['pay', 'transfer'].includes(t.op)))
  )
    return;
  const historyPrice = 1 - s.memory.opinions[id].regard / 150;
  const premium = Math.ceil(requested * factor * historyPrice - offered);
  if (premium <= Math.max(2, requested * 0.12)) return;
  const revised: (T | Term)[] = structuredClone(terms);
  const fee = revised.find(
    (t) =>
      t.op === 'pay' &&
      t.from === 'player' &&
      t.item === 'gold' &&
      !t.after &&
      !t.every &&
      !t.whenOwned,
  );
  if (fee) fee.amount += premium;
  else revised.push({ op: 'pay', from: 'player', item: 'gold', amount: premium });
  if (
    revised.length > 8 ||
    exchange(s, id, revised) ||
    revised
      .filter((t) => t.op === 'pay' && t.from === 'player' && t.item === 'gold')
      .reduce((n, t) => n + t.amount, 0) > s.gold.player
  )
    return { terms: [], reply: 'That would leave my court worse off. What else can you offer?' };
  return {
    terms: revised,
    reply:
      'I would sign for another ' +
      premium +
      ' gold. ' +
      (mood === 'Anxious'
        ? 'Replacing troops in this battle is costly.'
        : mood === 'Resentful'
          ? 'Your word alone carries little weight here.'
          : 'My court needs value in return.'),
  };
}
export function correspondent(e: GameEvent) {
  return e.side === 'player' ? 'sender' : rulers[e.speaker ?? 'veyra'].name;
}
export function describeCourt(t: CourtTerm, id: Ruler) {
  if (t.op === 'join') return rulers[id].realm + ' joins your realm';
  const asset =
    t.op === 'transfer'
      ? STATS[t.item as Kind].name + ' ' + (t.amount === 1 ? 'company' : 'companies')
      : t.item;
  return (t.from === 'player' ? 'You send ' : rulers[id].name + ' sends ') + t.amount + ' ' + asset;
}
