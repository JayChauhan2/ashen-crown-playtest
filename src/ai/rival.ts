import type { Region } from '../sim/courts';
import { ARMY_CAP, distance, MATERIAL_COST, other, STATS } from '../sim/data';
import type { Command, Frame, Kind, PlayerModel, Side, State } from '../sim/types';

// A future server-side API provider can implement this contract. It never receives
// a writable State and never executes actions. The referee validates its result.
export interface StrategyProvider {
  propose(
    observation: Readonly<{ frame: Frame; player: PlayerModel; legalTargets: string[] }>,
    signal: AbortSignal,
  ): Promise<{ target: string; reason: string }>;
}
export function rivalOrders(s: State, side: Side = 'enemy'): Command[] {
  const commands: Command[] = [],
    units = s.units.filter((u) => u.side === side),
    enemies = s.units.filter((u) => u.side === other(side));
  const keep = s.sites.find((t) => t.kind === 'keep' && t.owner === side)!;
  if (!keep) return commands;
  const independentCount = s.sites.filter((t) => t.kind === 'seat' && t.owner === 'neutral').length;
  const profile = side === 'enemy' && !s.options.legacyMemory ? s.memory.opinions.veyra : undefined;
  const expectsRaids =
    !!profile && profile.attacks >= 4 && profile.attacks / Math.max(1, profile.orders) > 0.55;
  const defending = enemies.filter((u) => distance(u, keep) < 14).length;
  const preferred: Kind[] = !units.some((u) => u.kind === 'commander')
    ? ['commander', 'warden', 'kiln', 'moth']
    : independentCount &&
        !defending &&
        (!expectsRaids || units.some((u) => u.kind === 'kiln')) &&
        units.filter((u) => u.kind === 'moth').length < 2
      ? ['moth', 'warden', 'kiln']
      : (expectsRaids || defending >= 2 || enemies.length > 5) &&
          units.filter((u) => u.kind === 'kiln').length < units.length * 0.4
        ? ['kiln', 'warden', 'moth']
        : ['warden', 'kiln', 'moth'];
  const kind = preferred.find(
    (k) =>
      s.gold[side] >= STATS[k].cost &&
      s.timber[side] >= MATERIAL_COST[k].timber &&
      s.stone[side] >= MATERIAL_COST[k].stone,
  );
  if (
    kind &&
    keep.queue.length < 2 &&
    units.length + keep.queue.length < ARMY_CAP &&
    !(kind === 'commander' && keep.queue.includes('commander'))
  )
    commands.push({ type: 'recruit', kind });
  const development = s.sites.find((t) => t.kind === 'seat' && t.owner === side && !t.charter);
  if (development && s.timber[side] >= 40 && s.stone[side] >= 23)
    commands.push({
      type: 'charter',
      site: development.id,
      kind: s.stone[side] < s.timber[side] ? 'foundry' : 'market',
    });
  if (s.gold[side] >= 240 && s.timber[side] >= 35 && !s.pact) {
    const independent = s.sites
      .filter(
        (t) =>
          t.kind === 'seat' &&
          t.owner === 'neutral' &&
          !t.capture &&
          !enemies.some((u) => distance(u, t) < 10),
      )
      .sort((a, b) => distance(keep, a) - distance(keep, b))[0];
    if (independent) commands.push({ type: 'envoy', site: independent.id });
  }
  const emergency = enemies.filter((u) => distance(u, keep) < 14);
  const forced =
    side === 'enemy' && s.tick < s.ai.focusUntil
      ? s.sites.find((t) => t.id === s.ai.target)
      : undefined;
  const anticipatesPressure =
    side === 'enemy' && s.model.confidence > 0.25 && s.model.aggression > 0.6;
  const targets = s.sites
    .filter(
      (t) =>
        t.kind !== 'keep' &&
        (t.owner !== side ||
          (anticipatesPressure && enemies.some((u) => distance(u, t) < 10)) ||
          (t.kind === 'seat' &&
            (profile?.fronts[t.id as Region] ?? 0) >= 3 &&
            enemies.some((u) => distance(u, t) < 15))),
    )
    .sort((a, b) => {
      const cost = (t: typeof a) => {
        const nameHash = [...t.id].reduce(
          (n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619),
          2166136261,
        );
        const preference =
          (Math.imul(s.seed ^ nameHash ^ Math.floor(s.tick / 400), 0x45d9f3b) >>> 0) / 4294967296;
        return (
          distance(keep, t) * 0.12 +
          enemies.filter((u) => distance(u, t) < 9).length * 3 -
          (t.kind === 'seat'
            ? 7
            : (t.kind === 'mill' && s.timber[side] < 12) ||
                (t.kind === 'quarry' && s.stone[side] < 8)
              ? 9
              : 0) -
          (anticipatesPressure && t.owner === side ? 5 : 0) -
          (t.kind === 'seat' ? Math.min(2, (profile?.fronts[t.id as Region] ?? 0) * 0.5) : 0) +
          preference * 2
        );
      };
      return cost(a) - cost(b) || a.id.localeCompare(b.id);
    });
  const primary = emergency.length
    ? keep
    : (forced ?? targets[0] ?? s.sites.find((t) => t.kind === 'keep' && t.owner === other(side))!);
  if (side === 'enemy') {
    s.ai.target = primary.id;
    if (!forced)
      s.ai.doctrine = emergency.length
        ? 'Defend the keep'
        : `${primary.owner === side ? 'Defend' : 'Take'} ${primary.name}`;
  }
  const cache = s.director.events.find((e) => e.status === 'active');
  units.forEach((u, i) => {
    if (
      u.kind === 'commander' &&
      u.abilityReady <= s.tick &&
      units.some((a) => distance(a, u) < 9 && a.hp < a.maxHp * 0.65)
    )
      commands.push({ type: 'ability', id: u.id });
    if (u.hp < u.maxHp * 0.23 && distance(u, keep) > 9 && !emergency.length) {
      commands.push({ type: 'order', ids: [u.id], pos: keep, attack: false });
      return;
    }
    if (u.attackTarget || (u.path.length && !emergency.length && !forced)) return;
    const destination =
      cache && i === units.length - 1
        ? cache.pos
        : !emergency.length && !forced && i % 4 === 3 && targets[1]
          ? targets[1]
          : primary;
    if (distance(u, destination) > 3)
      commands.push({
        type: 'order',
        ids: [u.id],
        pos: {
          x: destination.x + (side === 'player' ? -1 : 1),
          z: destination.z + ((i % 3) - 1) * 1.4,
        },
        attack: true,
      });
  });
  return commands;
}
