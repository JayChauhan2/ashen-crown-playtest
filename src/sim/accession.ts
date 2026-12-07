import { distance } from './data';
import { restricted } from './treaties';
import type { State, Side, Site } from './types';

export function accessionError(s: State, side: Side, seat: Site) {
  if (restricted(s, 'protect', side, seat.id) || restricted(s, 'peace', side, 'both'))
    return 'Your treaty protects that capital.';
  if (seat.owner !== 'neutral' || s.pact || seat.capture > 0)
    return 'Only an independent capital at peace can join.';
  if (s.units.some((u) => u.side !== side && distance(u, seat) < 10))
    return 'A rival company is guarding this capital.';
  return null;
}
