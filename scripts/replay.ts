import { readFileSync } from 'node:fs';
import { replay } from '../src/sim/engine';
const file = process.argv[2];
if (!file) throw new Error('Usage: npm run replay -- path/to/battle.json');
const s = replay(JSON.parse(readFileSync(file, 'utf8')));
console.log(
  JSON.stringify(
    {
      tick: s.tick,
      winner: s.winner,
      scores: s.score,
      squads: s.units.length,
      events: s.events.length,
      trust: s.trust,
    },
    null,
    2,
  ),
);
