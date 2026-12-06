import { command, step } from '../src/sim/engine';
import { createState } from '../src/sim/state';
import { rivalOrders } from '../src/ai/rival';
import { walkable } from '../src/sim/data';
const count = Math.min(10000, Math.max(1, Number(process.argv[2]) || 100));
const outcomes = { player: 0, enemy: 0, draw: 0 };
const durations: number[] = [];
let violations = 0,
  captures = 0,
  interventions = 0;
const started = performance.now();
for (let seed = 1; seed <= count; seed++) {
  const s = createState(seed);
  const cadence = [40, 60, 80, 120][seed % 4];
  while (!s.winner) {
    if (s.tick >= 70 && (s.tick - 70) % cadence === 0)
      for (const c of rivalOrders(s, 'player')) command(s, 'player', c, false);
    step(s);
    if (s.tick % 10 === 0) {
      if (
        s.units.some((u) => !walkable(u) || !Number.isFinite(u.hp) || u.hp < 0 || u.hp > u.maxHp) ||
        [s.gold, s.stone, s.timber].some((bank) =>
          Object.values(bank).some((n) => !Number.isFinite(n) || n < 0),
        ) ||
        s.units.filter((u) => u.side === 'player').length > 18 ||
        s.units.filter((u) => u.side === 'enemy').length > 18
      )
        violations++;
    }
  }
  outcomes[s.winner]++;
  durations.push(s.tick / 10);
  captures += s.events.filter((e) => e.type === 'capture').length;
  interventions += s.director.events.length;
  if (seed % 10 === 0)
    console.log(`Completed ${seed}/${count}; invariant violations: ${violations}`);
}
console.log(
  JSON.stringify(
    {
      matches: count,
      outcomes,
      meanDurationSeconds: durations.reduce((a, b) => a + b, 0) / count,
      meanCaptures: captures / count,
      meanEvents: interventions / count,
      invariantViolations: violations,
      wallSeconds: (performance.now() - started) / 1000,
      note: 'Scripted-agent engineering checks, not evidence of human enjoyment or trained intelligence.',
    },
    null,
    2,
  ),
);
if (violations) process.exitCode = 1;
