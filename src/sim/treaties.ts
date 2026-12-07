import { remember } from './royal-memory';
import { describeCourt, exchange } from './courts';
import { other } from './data';
import { annex } from './kingdoms';
import { emit } from './state';
import type { Command, Kind, Side, State } from './types';

export const operations = [
  'pay',
  'transfer',
  'cede',
  'peace',
  'protect',
  'limit-recruitment',
  'limit-building',
  'deploy',
  'train',
  'build-market',
  'build-foundry',
] as const;
export type Term = {
  op: (typeof operations)[number];
  from: Side;
  item: string;
  amount: number;
  after?: number;
  every?: number;
  times?: number;
  whenOwned?: string;
};
export type Draft = { id: number; terms: Term[]; expires: number };
export type Agreement = { id: number; start: number; terms: Term[]; completed: number[] };
type Enact = (s: State, side: Side, c: Command, record: false) => string | null;
const mandates = ['deploy', 'train', 'build-market', 'build-foundry'];
const ongoing = (t: Term) =>
  ['peace', 'protect', 'limit-recruitment', 'limit-building'].includes(t.op);
const resources = ['gold', 'stone', 'timber'] as const;
type Resource = (typeof resources)[number];
export const realm = (side: Side) => (side === 'player' ? 'You' : 'Veyra');
const place = (s: State, id: string) => s.sites.find((t) => t.id === id)?.name ?? id;
const unitNames: Record<Kind, string> = {
  warden: 'Stonebinders',
  moth: 'Lantern moths',
  kiln: 'Kiln crews',
  commander: 'commanders',
};

export function describe(s: State, t: Term) {
  const who = realm(t.from);
  const company = unitNames[t.item as Kind];
  const action = (() => {
    switch (t.op) {
      case 'transfer':
        return describeCourt(t, 'veyra');
      case 'pay':
        return t.from === 'player'
          ? `You send Veyra ${t.amount} ${t.item}`
          : `Veyra sends you ${t.amount} ${t.item}`;
      case 'cede':
        return t.from === 'player'
          ? `You give Veyra ${place(s, t.item)}`
          : `Veyra gives you ${place(s, t.item)}`;
      case 'peace':
        return `${t.amount}s ceasefire`;
      case 'protect':
        return `${who} will leave ${place(s, t.item)} unclaimed for ${t.amount}s`;
      case 'deploy':
        return `${who} will send ${t.amount} ${t.amount === 1 ? 'company' : 'companies'} to ${place(s, t.item)}`;
      case 'train':
        return `${who} will recruit ${company}`;
      case 'build-market':
      case 'build-foundry':
        return `${who} will build a ${t.op.slice(6)} in ${place(s, t.item)}`;
      case 'limit-recruitment':
        return `${who} will suspend ${company} recruitment for ${t.amount}s`;
      case 'limit-building':
        return `${who} will suspend ${t.item} construction for ${t.amount}s`;
    }
  })();
  return (
    action +
    (t.after ? ` after ${t.after}s` : '') +
    ((t.times ?? 1) > 1 ? `, ${t.times} times at ${t.every}s intervals` : '') +
    (t.whenOwned
      ? `, if ${t.from === 'player' ? 'you hold' : 'Veyra holds'} ${place(s, t.whenOwned)}`
      : '')
  );
}
const seconds = (n: unknown, max: number) =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max;
export function validate(s: State, terms: Term[]): string | null {
  if (!Array.isArray(terms) || terms.length === 0 || terms.length > 8)
    return 'A letter can bind one to eight clauses.';
  const offered = new Set<string>();
  const debit = {
    player: { gold: 0, timber: 0, stone: 0 },
    enemy: { gold: 0, timber: 0, stone: 0 },
  };
  for (const t of terms) {
    if (
      !t ||
      !operations.includes(t.op) ||
      !['player', 'enemy'].includes(t.from) ||
      !seconds(t.amount, 999) ||
      t.amount < 1 ||
      !seconds(t.after ?? 0, 300) ||
      !seconds(t.every ?? 0, 120) ||
      !seconds(t.times ?? 1, 12) ||
      (t.times ?? 1) < 1 ||
      ((t.times ?? 1) > 1 && (!t.every || t.op !== 'pay')) ||
      ((t.times ?? 1) === 1 && t.every) ||
      (t.whenOwned && !s.sites.some((v) => v.id === t.whenOwned))
    )
      return 'Those terms need a valid amount, place and timetable.';
    const site = s.sites.find((v) => v.id === t.item);
    if (t.op === 'pay') {
      if (!resources.includes(t.item as Resource))
        return 'Only gold, timber and stone can change hands.';
      if (!t.after && !t.whenOwned) debit[t.from][t.item as Resource] += t.amount;
    } else if (t.op === 'transfer') {
      continue; // Validated together against pre-exchange armies.
    } else if (t.op === 'cede') {
      if (
        t.amount !== 1 ||
        !site ||
        site.kind === 'keep' ||
        offered.has(site.id) ||
        (!t.after && !t.whenOwned && (site.owner !== t.from || site.capture > 0))
      )
        return 'A ruler must hold an uncontested site to transfer it.';
      offered.add(site.id);
    } else if (
      t.amount > 180 ||
      (t.op === 'protect' && (!site || site.kind === 'keep')) ||
      (t.op === 'peace' && (t.item !== 'both' || s.pact || s.tick < s.truceReady)) ||
      ((t.op === 'limit-recruitment' || t.op === 'train') && !Object.hasOwn(unitNames, t.item)) ||
      (t.op === 'deploy' && (!site || t.amount > 18)) ||
      (t.op.startsWith('build-') && site?.kind !== 'seat') ||
      ((t.op === 'train' || t.op.startsWith('build-')) && t.amount !== 1) ||
      (t.op === 'limit-building' && !['camp', 'market', 'foundry'].includes(t.item))
    )
      return 'That restriction cannot take effect on these terms.';
  }
  for (const side of ['enemy', 'player'] as const)
    for (const r of resources)
      if (debit[side][r] > s[r][side]) return `${realm(side)} cannot fund the full ${r} payment.`;
  return exchange(s, 'veyra', terms);
}
const due = (a: Agreement, i: number) =>
  a.start + 10 * ((a.terms[i].after ?? 0) + (a.terms[i].every ?? 0) * a.completed[i]);
export function restricted(
  s: State,
  op: 'protect' | 'limit-recruitment' | 'limit-building' | 'peace',
  side: Side,
  item: string,
) {
  return s.agreements.some((a) =>
    a.terms.some(
      (t, i) =>
        t.op === op &&
        (op === 'peace' || t.from === side) &&
        t.item === item &&
        a.completed[i] === 1 &&
        s.tick < a.start + 10 * ((t.after ?? 0) + t.amount),
    ),
  );
}
export function tickAgreements(s: State, enact: Enact, signingId?: number) {
  for (const a of s.agreements) {
    const transfers = a.terms.filter((t, i) => t.op === 'transfer' && !a.completed[i]);
    if (transfers.length) {
      const error = exchange(s, 'veyra', transfers, true);
      if (error) return error;
    }
    for (const [i, t] of a.terms.entries()) {
      if (a.completed[i] >= (t.times ?? 1) || s.tick < due(a, i)) continue;
      a.completed[i]++;
      if (t.whenOwned && !s.sites.some((v) => v.id === t.whenOwned && v.owner === t.from)) {
        // A condition is checked on the due tick. Skipped restrictions never activate.
        if (ongoing(t)) a.completed[i] = 2;
        emit(s, {
          type: 'speech',
          side: 'enemy',
          text: 'The condition for this clause was unmet: ' + describe(s, t),
        });
        continue;
      }
      const receiver = other(t.from);
      let fulfilled = true;
      if (t.op === 'pay') {
        const bank = s[t.item as Resource];
        fulfilled = bank[t.from] >= t.amount;
        if (fulfilled) {
          bank[t.from] -= t.amount;
          bank[receiver] += t.amount;
          if (t.item === 'gold') s.spent[t.from] += t.amount;
        }
      } else if (t.op === 'cede') {
        const site = s.sites.find((v) => v.id === t.item)!;
        fulfilled = site.owner === t.from && !site.capture;
        if (fulfilled) {
          site.owner = receiver;
          site.capturing = null;
          if (site.kind === 'seat') annex(site, s.sites);
        }
      }
      if (mandates.includes(t.op)) {
        const site = s.sites.find((tgt) => tgt.id === t.item);
        if (t.op === 'deploy' && site) {
          const units = s.units
            .filter((u) => u.side === t.from)
            .sort(
              (a, b) =>
                Math.hypot(a.x - site.x, a.z - site.z) - Math.hypot(b.x - site.x, b.z - site.z),
            )
            .slice(0, t.amount);
          fulfilled =
            units.length === t.amount &&
            !enact(
              s,
              t.from,
              {
                type: 'order',
                ids: units.map((u) => u.id),
                pos: { x: site.x, z: site.z },
                attack: false,
              },
              false,
            );
        } else if (t.op === 'train')
          fulfilled = !enact(s, t.from, { type: 'recruit', kind: t.item as Kind }, false);
        else if (site)
          fulfilled = !enact(
            s,
            t.from,
            {
              type: 'charter',
              site: site.id,
              kind: t.op === 'build-market' ? 'market' : 'foundry',
            },
            false,
          );
        else fulfilled = false;
      }
      if (t.from === 'player' && !ongoing(t) && (t.after || t.every || !fulfilled))
        remember(s, {
          audience: 'veyra',
          kind: fulfilled ? 'kept' : 'broken',
          text:
            (fulfilled ? 'You delivered on the agreement: ' : 'A promised delivery failed: ') +
            describe(s, t),
        });
      if (!fulfilled && signingId === a.id)
        return 'These terms cannot all be fulfilled now. Revise the draft.';
      if (!fulfilled) {
        if (t.from === 'player') s.trust = Math.max(0, s.trust - 10);
        emit(s, {
          type: 'speech',
          side: 'enemy',
          text: 'A treaty delivery fell through: ' + describe(s, t),
        });
      } else if (t.op === 'peace')
        s.truceReady = Math.max(s.truceReady, s.tick + t.amount * 10 + 450);
    }
  }
  for (const a of s.agreements)
    for (const [i, t] of a.terms.entries()) {
      if (
        ongoing(t) &&
        a.completed[i] === 1 &&
        s.tick >= a.start + 10 * ((t.after ?? 0) + t.amount)
      ) {
        if (t.from === 'player' || t.op === 'peace')
          remember(s, {
            kind: 'kept',
            audience: 'veyra',
            text: 'Your agreement ran its course: ' + describe(s, t),
          });
        if (!s.options.legacyMemory) a.completed[i] = 2;
      }
    }
  s.agreements = s.agreements.filter((a) =>
    a.terms.some(
      (t, i) =>
        a.completed[i] < (t.times ?? 1) ||
        (ongoing(t) && a.completed[i] === 1 && s.tick < a.start + 10 * ((t.after ?? 0) + t.amount)),
    ),
  );
}
export function sign(s: State, id: number, enact: Enact) {
  const draft = s.draft;
  if (!draft || draft.id !== id || draft.expires <= s.tick) return 'That draft has expired.';
  const error = validate(s, draft.terms);
  if (error) return error;
  if (s.agreements.length >= 12) return 'Too many agreements are already in force.';
  const agreement = {
    id,
    start: s.tick,
    terms: structuredClone(draft.terms),
    completed: draft.terms.map(() => 0),
  };
  // Verify the combined effects and all ordinary command costs before committing any clause.
  // Preview fresh effects without copying years of correspondence into a throwaway battle.
  const preview: State = {
    ...structuredClone({ ...s, memory: undefined }),
    memory: {
      ...s.memory,
      notes: [],
      opinions: structuredClone(s.memory.opinions),
      lastPressure: { ...s.memory.lastPressure },
    },
  };
  preview.agreements.push(structuredClone(agreement));
  const rejected = tickAgreements(preview, enact, id);
  if (rejected) return rejected;
  s.agreements.push(agreement);
  s.draft = null;
  if (
    !s.options.legacyLetters &&
    draft.terms.some((t) => t.op === 'transfer' && t.from === 'player')
  )
    s.trust = Math.min(90, s.trust + 3);
  remember(s, {
    audience: 'veyra',
    kind: 'sign',
    text: 'You signed: ' + draft.terms.map((t) => describe(s, t)).join('; '),
  });
  emit(s, { type: 'speech', side: 'player', text: 'I sign these terms.' });
  emit(s, { type: 'speech', side: 'enemy', text: 'You have my seal.' });
  tickAgreements(s, enact);
  return null;
}
