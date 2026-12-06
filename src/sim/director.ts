import { distance, walkable } from './data';
import { frame } from './intelligence';
import { emit } from './state';
import type { Pos, State } from './types';

export const CACHE_RULES = Object.freeze({
  warning: 180,
  lifetime: 650,
  holdSeconds: 5,
  gold: 90,
  cooldown: 700,
  castleDistance: 18,
});
export function validateCache(s: State, pos: Pos): string | null {
  if (
    !pos ||
    !Number.isFinite(pos.x) ||
    !Number.isFinite(pos.z) ||
    !walkable(pos) ||
    Math.abs(pos.x) > 20 ||
    Math.abs(pos.z) > 26
  )
    return 'Choose reachable ground near the frontier.';
  if (s.winner || s.tick > 4200 || s.tick < 450) return 'Outside the event window.';
  if (s.director.budget <= 0) return 'Event budget exhausted.';
  if (s.pact) return 'Do not interrupt an agreement.';
  if (s.director.events.some((e) => e.status === 'warning' || e.status === 'active'))
    return 'An opportunity is already pending.';
  if (s.director.events.some((e) => s.tick - e.announced < CACHE_RULES.cooldown))
    return 'The battlefield needs a breather.';
  if (s.sites.some((t) => t.kind === 'keep' && distance(t, pos) < CACHE_RULES.castleDistance))
    return 'Too close to a keep.';
  if (s.director.events.some((e) => distance(e.pos, pos) < 5))
    return 'Do not repeat the same location.';
  return null;
}
export function proposeCache(s: State, pos: Pos): boolean {
  const reason = validateCache(s, pos);
  s.director.decisions.push({
    tick: s.tick,
    status: reason ? 'rejected' : 'executed',
    kind: 'cache',
    reason: reason ?? 'A contestable reward during a lull.',
    propensity: 1,
    ...(pos && Number.isFinite(pos.x) && Number.isFinite(pos.z)
      ? { pos: { x: pos.x, z: pos.z } }
      : {}),
  });
  if (reason) return false;
  const point = { x: pos.x, z: pos.z };
  s.director.events.push({
    id: s.nextId++,
    kind: 'cache',
    pos: point,
    announced: s.tick,
    arrives: s.tick + CACHE_RULES.warning,
    expires: s.tick + CACHE_RULES.lifetime,
    status: 'warning',
    progress: 0,
    before: frame(s).tension,
  });
  s.director.budget--;
  emit(s, {
    type: 'cache-warning',
    pos: point,
    text: 'Supplies arrive in 18 seconds. Either army can claim them.',
  });
  return true;
}
export function runDirector(s: State) {
  for (const e of s.director.events) {
    if (e.status === 'warning' && s.tick >= e.arrives) {
      e.status = 'active';
      emit(s, {
        type: 'cache-ready',
        pos: e.pos,
        text: 'The supply cache is open. Hold it to claim 90 gold.',
      });
    }
    if (e.status === 'active') {
      const player = s.units.some((u) => u.side === 'player' && distance(u, e.pos) < 4);
      const enemy = s.units.some((u) => u.side === 'enemy' && distance(u, e.pos) < 4);
      if (player !== enemy) {
        const side = player ? 'player' : 'enemy';
        if (e.occupying !== side) {
          e.occupying = side;
          e.progress = 0;
        }
        e.progress += 0.1;
      } else e.progress = Math.max(0, e.progress - 0.1);
      if (e.progress >= CACHE_RULES.holdSeconds && e.occupying) {
        e.status = 'claimed';
        e.claimant = e.occupying;
        s.gold[e.claimant] += CACHE_RULES.gold;
        emit(s, {
          type: 'cache-claimed',
          side: e.claimant,
          pos: e.pos,
          text: `${e.claimant === 'player' ? 'You' : 'The queen'} claimed the supplies. +90 gold.`,
        });
      } else if (s.tick >= e.expires) {
        e.status = 'expired';
        emit(s, { type: 'cache-expired', text: 'The unclaimed supplies were withdrawn.' });
      }
    }
    if (e.outcome === undefined && s.tick >= e.arrives + 300)
      e.outcome = frame(s).tension - e.before;
  }
  if (s.tick < s.director.nextCheck || !s.director.budget || s.pact || s.tick > 4200) return;
  s.director.nextCheck = s.tick + 700;
  const f = frame(s);
  if (
    f.tension > Math.min(0.65, f.targetTension + 0.12) ||
    s.director.events.some((e) => e.status === 'warning' || e.status === 'active')
  )
    return;
  const locations = [
    { x: -10, z: 11 },
    { x: 10, z: -11 },
    { x: -10, z: -11 },
  ];
  const available = locations.filter((p) => !s.director.events.some((e) => distance(p, e.pos) < 5));
  if (s.model.state === 'struggling') available.sort((a, b) => a.x - b.x);
  if (available.length) proposeCache(s, available[0]);
}
