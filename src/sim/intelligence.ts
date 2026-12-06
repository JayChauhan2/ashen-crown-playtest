import { clamp, distance, STATS } from './data';
import type { Frame, Side, State } from './types';
export const income = (s: State, side: Side) =>
  1.5 +
  s.sites
    .filter((t) => t.owner === side)
    .reduce(
      (n, t) =>
        n +
        { mine: 2.5, forge: 1, mill: 0, quarry: 0, seat: 0.5, keep: 0 }[t.kind] +
        (t.charter === 'market' ? 2 : 0),
      0,
    );
export function frame(s: State): Frame {
  const power = (side: Side) =>
    s.units
      .filter((u) => u.side === side)
      .reduce((n, u) => n + (u.hp / STATS[u.kind].hp) * (u.kind === 'commander' ? 2 : 1), 0);
  const contested = s.sites.filter(
    (t) =>
      s.units.some((u) => u.side === 'player' && distance(u, t) < 9) &&
      s.units.some((u) => u.side === 'enemy' && distance(u, t) < 9),
  ).length;
  const fighting = s.units.filter((u) => u.attackTarget).length / Math.max(1, s.units.length);
  const elapsed = s.tick / 10;
  const phase =
    elapsed < 35
      ? 'Opening'
      : elapsed < 95
        ? 'Build'
        : elapsed < 180
          ? 'Clash'
          : elapsed < 220
            ? 'Breather'
            : 'Climax';
  const targetTension = { Opening: 0.2, Build: 0.4, Clash: 0.7, Breather: 0.35, Climax: 0.8 }[
    phase
  ];
  return {
    tick: s.tick,
    playerPower: power('player'),
    enemyPower: power('enemy'),
    playerSites: s.sites.filter((t) => t.owner === 'player').length,
    enemySites: s.sites.filter((t) => t.owner === 'enemy').length,
    playerIncome: income(s, 'player'),
    enemyIncome: income(s, 'enemy'),
    playerScore: s.score.player,
    enemyScore: s.score.enemy,
    tension: clamp(
      fighting * 0.6 + contested * 0.12 + (Math.max(s.score.player, s.score.enemy) / 45) * 0.25,
      0,
      1,
    ),
    targetTension,
    contested,
    phase,
  };
}
export function observe(s: State) {
  const f = frame(s);
  s.frames.push(f);
  const commands = s.journal.filter(
    (e) =>
      e.tick > s.tick - 900 &&
      (e.side === 'player' || (e.command.type === 'council' && e.command.message)),
  );

  const types = new Set(
    commands.map((e) => (e.command.type === 'council' ? 'chat' : e.command.type)),
  );
  const moves = commands.filter((e) => e.command.type === 'order');
  const attacks = moves.filter(
    (e) => e.command.type === 'order' && (e.command.attack || e.command.pos.x > 0),
  );
  const recent = moves
    .slice(-4)
    .map((e) =>
      e.command.type === 'order'
        ? `${Math.round(e.command.pos.x / 8)},${Math.round(e.command.pos.z / 8)}`
        : '',
    );
  s.model = {
    aggression: attacks.length / Math.max(1, moves.length),
    diversity: Math.min(1, types.size / 6),
    repetition: recent.length ? 1 - new Set(recent).size / recent.length : 0,
    spending: s.spent.player / Math.max(1, s.spent.player + s.gold.player),
    diplomacy:
      commands.filter((e) => e.command.type === 'chat' || e.command.type === 'council').length /
      Math.max(1, commands.length),
    confidence: Math.min(1, commands.length / 15),
    state:
      f.playerPower < f.enemyPower * 0.65
        ? 'struggling'
        : f.playerPower > f.enemyPower * 1.6
          ? 'dominating'
          : attacks.length > moves.length * 0.6
            ? 'pressing'
            : moves.length < 3 && s.tick > 600
              ? 'holding'
              : 'exploring',
  };
}
