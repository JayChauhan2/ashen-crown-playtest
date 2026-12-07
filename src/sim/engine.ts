import {
  remember,
  rememberOrder,
  territory,
  rememberLetter,
  type MemoryEntry,
} from './royal-memory';
import { accessionError } from './accession';
import { bargain, regions, rulers, exchange, describeCourt, type Audience } from './courts';
import { describe, restricted, sign, tickAgreements, validate } from './treaties';
import { annex, district } from './kingdoms';
import { rivalOrders } from '../ai/rival';
import {
  ARMY_CAP,
  MATERIAL_COST,
  clamp,
  distance,
  DT,
  LIMIT,
  other,
  SCORE_TO_WIN,
  STATS,
  walkable,
} from './data';
import { accept, breakPact, chat, councilSites, diplomacyTick, say } from './diplomacy';
import { income, observe } from './intelligence';
import { runDirector } from './director';
import { route } from './path';
import { createState, emit, spawn } from './state';
import type { Command, Order, Pos, Side, State, Unit } from './types';

const validPos = (p: Pos | undefined) =>
  !!p &&
  Number.isFinite(p.x) &&
  Number.isFinite(p.z) &&
  Math.abs(p.x) <= 100 &&
  Math.abs(p.z) <= 100;
export function command(s: State, side: Side, c: Command, record = true): string | null {
  if (s.winner) return 'The battle has ended.';
  if ((side !== 'player' && side !== 'enemy') || !c || typeof c.type !== 'string')
    return 'Invalid command.';
  if ((c.type === 'order' || c.type === 'rally') && c.pos)
    c = { ...c, pos: { x: c.pos.x, z: c.pos.z } };
  if (record) s.journal.push({ tick: s.tick, side, command: structuredClone(c) });
  const keep = s.sites.find((t) => t.owner === side && t.kind === 'keep');
  const speak = (audience: Audience, side: Side, text: string, speaker?: keyof typeof rulers) =>
    emit(s, { type: 'speech', audience, side, speaker, text: text.slice(0, 800) });
  if (c.type === 'court-sign' || c.type === 'court-decline') {
    if (side !== 'player' || !regions.includes(c.audience)) return 'Unknown signatory.';
    const audience = c.audience;
    const court = s.courts[audience],
      draft = court.draft;
    if (!draft || draft.id !== c.id || s.tick >= draft.expires) return 'That draft has expired.';
    if (c.type === 'court-sign') {
      const error = exchange(s, c.audience, draft.terms, true);
      if (error) return error;
      court.relations = Math.min(85, court.relations + 5);
    }
    remember(s, {
      kind: c.type === 'court-sign' ? 'sign' : 'decline',
      audience: c.audience,
      text:
        (c.type === 'court-sign' ? 'You signed: ' : 'You declined: ') +
        draft.terms.map((t) => describeCourt(t, audience)).join('; '),
    });
    if (c.type === 'court-sign' && draft.terms.some((t) => t.op === 'join'))
      remember(s, {
        kind: 'alliance',
        audience: 'all',
        region: c.audience,
        text: rulers[c.audience].realm + ' joined you by treaty.',
      });
    court.draft = null;
    speak(
      c.audience,
      'player',
      c.type === 'court-sign' ? 'I sign these terms.' : 'I decline these terms.',
    );
    if (c.type === 'court-sign')
      speak(c.audience, 'enemy', 'The exchange is complete.', c.audience);
    return null;
  }
  if (c.type === 'court-letter') {
    const id = c.audience;
    if (
      side !== 'enemy' ||
      (id !== 'all' && !regions.includes(id)) ||
      typeof c.message !== 'string' ||
      !Array.isArray(c.replies) ||
      !c.replies.length ||
      c.replies.length > 6 ||
      !Array.isArray(c.terms) ||
      c.terms.length > 8 ||
      new Set(c.replies.map((r) => r?.speaker)).size !== c.replies.length ||
      c.replies.some(
        (r) =>
          !r ||
          !Object.hasOwn(rulers, r.speaker) ||
          typeof r.reply !== 'string' ||
          (id !== 'all' && r.speaker !== id),
      ) ||
      (id === 'all' && (c.terms.length || c.replies.length !== Object.keys(rulers).length))
    )
      return 'Invalid audience or letter.';
    rememberLetter(s, id, c.message, c.impression);
    speak(id, 'player', c.message);
    if (id === 'all') {
      for (const r of c.replies) speak(id, 'enemy', r.reply, r.speaker);
      return null;
    }
    const court = s.courts[id];
    let terms = c.terms,
      reply = c.replies[0].reply;
    if (terms.length) {
      const error = exchange(s, id, terms);
      const decision = error ? { terms: [], reply: error } : bargain(s, id, terms);
      if (decision) ({ terms, reply } = decision);
      court.draft = terms.length
        ? { id: s.nextId++, terms: structuredClone(terms), expires: s.tick + 900 }
        : null;
    } else if (c.withdraw) court.draft = null;
    speak(id, 'enemy', reply, id);
    if (terms.length)
      emit(s, {
        type: 'terms',
        audience: id,
        text: terms.map((t) => describeCourt(t, id)).join(' · '),
      });
    return null;
  }
  if (c.type === 'sign') return side === 'player' ? sign(s, c.id, command) : 'Only you can sign.';
  if (c.type === 'dismiss-draft') {
    if (side !== 'player') return 'Only you can decline.';
    if (s.draft)
      remember(s, {
        kind: 'decline',
        audience: 'veyra',
        text: 'You declined: ' + s.draft.terms.map((t) => describe(s, t)).join('; '),
      });
    s.draft = null;
    emit(s, { type: 'speech', side, text: 'I decline these terms.' });
    return null;
  }
  if (c.type === 'letter') {
    if (
      side !== 'enemy' ||
      typeof c.message !== 'string' ||
      typeof c.reply !== 'string' ||
      !Array.isArray(c.terms)
    )
      return 'Invalid letter.';
    rememberLetter(s, 'veyra', c.message, c.impression);
    emit(s, { type: 'speech', side: 'player', text: c.message.slice(0, 800) });
    if (c.terms.length) {
      const error = validate(s, c.terms);
      if (error) {
        s.draft = null;
        say(s, error + ' Send revised terms.');
        return null;
      }
      const ruling = s.options.legacyLetters ? undefined : bargain(s, 'veyra', c.terms);
      if (ruling) {
        if (!ruling.terms.length || validate(s, ruling.terms)) {
          s.draft = null;
          say(s, ruling.reply);
          return null;
        }
        c = { ...c, ...ruling };
      } else if (c.terms.some((t) => t.op === 'transfer')) {
        c = { ...c, reply: 'These terms suit my army. Send your seal when you are ready.' };
      }
      s.draft = { id: s.nextId++, expires: s.tick + 900, terms: structuredClone(c.terms) };
      s.proposal = null;
    } else if (c.withdraw) s.draft = null;
    say(s, c.reply.slice(0, 460));
    if (c.terms.length)
      emit(s, { type: 'terms', text: c.terms.map((t) => describe(s, t)).join(' · ') });
    return null;
  }
  if (c.type === 'recruit') {
    if (restricted(s, 'limit-recruitment', side, c.kind))
      return 'Recruitment is suspended by treaty.';
    if (!Object.hasOwn(STATS, c.kind)) return 'Unknown troop type.';
    if (!keep) return 'Your keep is lost.';
    if (keep.queue.length >= 4) return 'Recruit queue is full.';
    if (s.units.filter((u) => u.side === side).length + keep.queue.length >= ARMY_CAP)
      return 'Army limit reached.';
    if (
      c.kind === 'commander' &&
      (keep.queue.includes('commander') ||
        s.units.some((u) => u.side === side && u.kind === 'commander'))
    )
      return 'Your commander is already in the field.';
    if (s.gold[side] < STATS[c.kind].cost) return `You need ${STATS[c.kind].cost} gold.`;
    const materials = MATERIAL_COST[c.kind];
    if (s.timber[side] < materials.timber || s.stone[side] < materials.stone)
      return 'Capture a mill for timber or a quarry for stone.';
    s.timber[side] -= materials.timber;
    s.stone[side] -= materials.stone;
    s.gold[side] -= STATS[c.kind].cost;
    s.spent[side] += STATS[c.kind].cost;
    if (side === 'player')
      remember(s, {
        kind: 'recruit',
        audience: 'all',
        text: 'You recruited ' + STATS[c.kind].name + ' at Dawn Keep.',
      });
    keep.queue.push(c.kind);
    if (keep.queue.length === 1) keep.training = STATS[c.kind].train;
    emit(s, { type: 'recruit', side, text: `${STATS[c.kind].name} queued.` });
    return null;
  }
  if (c.type === 'order') {
    if (!Array.isArray(c.ids) || c.ids.length > ARMY_CAP || !validPos(c.pos))
      return 'Invalid destination.';
    const units = s.units.filter((u) => u.side === side && c.ids.includes(u.id));
    if (!units.length) return 'Select your soldiers first.';
    if (
      c.target &&
      !s.units.some((u) => u.id === c.target && u.side === other(side)) &&
      !s.sites.some((t) => t.id === c.target && t.owner === other(side) && t.kind === 'keep')
    )
      return 'That target cannot be attacked.';
    if (c.target && s.pact?.kind === 'truce') breakPact(s, side);
    const ordered: string[] = [];
    units.forEach((u, i) => {
      if (c.queue && u.orders.length >= 8) return;
      const pos = {
        x: clamp(c.pos.x + (units.length > 1 ? ((i % 3) - 1) * 1.7 : 0), -47, 47),
        z: clamp(
          c.pos.z +
            (units.length > 1 ? (Math.floor(i / 3) - Math.floor(units.length / 6)) * 1.7 : 0),
          -32,
          32,
        ),
      };
      const order = {
        type: c.attack ? ('attack' as const) : ('move' as const),
        pos,
        ...(c.target ? { target: c.target } : {}),
      };
      if (!c.queue) {
        u.orders = [];
        u.path = [];
        u.attackTarget = null;
      }
      ordered.push(u.id);
      u.orders.push(order);
      if (!u.path.length) u.path = route(u, pos);
    });
    if (side === 'player') rememberOrder(s, ordered, c.pos, !!c.attack, !!c.queue, c.target);
    emit(s, { type: 'order', side, pos: { x: c.pos.x, z: c.pos.z } });
    return null;
  }
  if (c.type === 'rally') {
    if (!keep || !validPos(c.pos)) return 'Choose a rally point on the battlefield.';
    keep.rally = route(keep, c.pos).at(-1)!;
    if (side === 'player')
      remember(s, {
        kind: 'rally',
        audience: 'all',
        region: territory(keep.rally),
        pos: { ...keep.rally },
        text: 'You set a rally point in ' + district(keep.rally).name + '.',
      });
    emit(s, { type: 'rally', side, pos: keep.rally });
    return null;
  }
  if (c.type === 'ability') {
    const u = s.units.find((u) => u.id === c.id && u.side === side && u.kind === 'commander');
    if (!u) return 'Select your commander.';
    if (s.tick < u.abilityReady)
      return `Rally ready in ${Math.ceil((u.abilityReady - s.tick) / 10)}s.`;
    u.abilityReady = s.tick + 350;
    for (const ally of s.units)
      if (ally.side === side && distance(ally, u) < 10)
        ally.hp = Math.min(ally.maxHp, ally.hp + 70);
    if (side === 'player')
      remember(s, {
        kind: 'heal',
        audience: 'all',
        region: territory(u),
        text: 'Your commander used Rally in ' + district(u).name + '.',
      });
    emit(s, { type: 'heal', side, pos: { x: u.x, z: u.z }, amount: 10 });
    return null;
  }
  if (c.type === 'charter' || c.type === 'envoy') {
    if (c.type === 'charter' && restricted(s, 'limit-building', side, c.kind))
      return 'Construction is suspended by treaty.';
    const seat = s.sites.find((t) => t.id === c.site && t.kind === 'seat');
    if (!seat) return 'Choose a kingdom capital.';
    if (c.type === 'charter') {
      if (seat.owner !== side || seat.charter || !['market', 'foundry'].includes(c.kind))
        return 'Choose an undeveloped capital you control.';
      if (s.timber[side] < 25 || s.stone[side] < 15)
        return 'Development costs 25 timber and 15 stone.';
      s.timber[side] -= 25;
      s.stone[side] -= 15;
      seat.charter = c.kind;
      if (side === 'player')
        remember(s, {
          kind: 'build',
          audience: 'all',
          region: territory(seat),
          text: 'You opened a ' + c.kind + ' in ' + seat.name + '.',
        });
      emit(s, {
        type: 'capture',
        side,
        target: seat.id,
        pos: { x: seat.x, z: seat.z },
        text: seat.name + ' opened a ' + c.kind + '.',
      });
      return null;
    }
    const issue = accessionError(s, side, seat);
    if (issue) return issue;
    if (s.gold[side] < 150 || s.timber[side] < 20)
      return 'An alliance costs 150 gold and 20 timber.';
    s.gold[side] -= 150;
    s.spent[side] += 150;
    s.timber[side] -= 20;
    if (side === 'player')
      remember(s, {
        kind: 'alliance',
        audience: 'all',
        region: territory(seat),
        text: seat.name + ' joined you peacefully.',
      });
    seat.owner = side;
    const court = s.courts[seat.id as keyof typeof s.courts];
    court.relations = side === 'player' ? 70 : 35;
    annex(seat, s.sites);
    emit(s, {
      type: 'capture',
      side,
      target: seat.id,
      pos: { x: seat.x, z: seat.z },
      text: seat.name + ' joined ' + (side === 'player' ? 'your realm.' : 'Veyra’s realm.'),
    });
    return null;
  }
  if (c.type === 'camp') {
    if (restricted(s, 'limit-building', side, 'camp'))
      return 'Camp construction is suspended by treaty.';
    const squad = s.units.find((u) => u.id === c.id && u.side === side);
    if (
      !squad ||
      squad.kind !== 'warden' ||
      squad.attackTarget ||
      s.gold[side] < 55 ||
      s.sites.some((t) => distance(t, squad) < 8)
    )
      return 'Station Stonebinders on open ground with 55 gold.';
    if (s.sites.filter((t) => t.id.startsWith('camp-')).length >= 8)
      return 'Field camp limit reached.';
    if (side === 'player')
      remember(s, {
        kind: 'camp',
        audience: 'all',
        region: territory(squad),
        text: 'You built a field camp in ' + district(squad).name + '.',
      });
    s.gold[side] -= 55;
    s.spent[side] += 55;
    const pos = { x: squad.x, z: squad.z };
    s.sites.push({
      ...pos,
      id: 'camp-' + s.nextId++,
      name: 'Field camp',
      kind: 'forge',
      owner: side,
      hp: 500,
      maxHp: 500,
      capture: 0,
      capturing: null,
      queue: [],
      training: 0,
      rally: pos,
    });
    emit(s, {
      type: 'capture',
      side,
      pos,
      text: 'Field camp raised. Nearby allies can recover here.',
    });
    return null;
  }
  if (c.type === 'council') {
    if (
      side !== 'enemy' ||
      typeof c.message !== 'string' ||
      typeof c.reply !== 'string' ||
      typeof c.action !== 'string'
    )
      return 'Invalid council order.';
    const [verb, id] = c.action.split(':');
    const site = councilSites(s, c.message).find((t) => t.id === id);
    if (!c.message && site && (verb === 'market' || verb === 'foundry' || verb === 'envoy')) {
      return command(
        s,
        side,
        verb === 'envoy'
          ? { type: 'envoy', site: site.id }
          : { type: 'charter', site: site.id, kind: verb },
        false,
      );
    }
    if (verb === 'defend' && site) {
      s.ai.target = site.id;
      s.ai.focusUntil = s.tick + 200;
      s.ai.nextPlan = s.tick;
      s.ai.doctrine = 'Defend ' + site.name;
    } else if (
      c.message &&
      (verb === 'peace' ||
        verb === 'tribute' ||
        verb === 'timber' ||
        (verb === 'cession' && site?.kind === 'seat') ||
        ((verb === 'promise' || verb === 'scout') && site?.kind === 'seat'))
    ) {
      const start = s.events.length;
      chat(
        s,
        verb === 'peace'
          ? 'truce'
          : verb === 'tribute'
            ? 'bribe'
            : verb === 'cession'
              ? 'buy ' + id
              : verb === 'timber'
                ? 'timber'
                : (verb === 'scout' ? 'rumor ' : 'promise ') + id,
      );
      rememberLetter(s, 'veyra', c.message);
      s.events[start].text = c.message.slice(0, 400);
      return null;
    } else if (verb !== 'talk' || !c.message) return 'Unavailable council action.';
    if (c.message) rememberLetter(s, 'veyra', c.message);
    if (c.message) emit(s, { type: 'speech', side: 'player', text: c.message.slice(0, 400) });
    if (c.message) say(s, c.reply.slice(0, 220));
    return null;
  }
  if (c.type === 'chat') {
    if (side !== 'player' || typeof c.text !== 'string') return 'Invalid message.';
    rememberLetter(s, 'veyra', c.text);
    chat(s, c.text);
    return null;
  }
  if (c.type === 'accept') {
    if (side !== 'player') return 'Only you can accept this offer.';
    const offer = s.proposal;
    const error = accept(s, c.proposal);
    if (!error && offer)
      remember(s, {
        kind: 'sign',
        audience: 'veyra',
        text:
          'You accepted Veyra’s ' +
          offer.type +
          ' agreement' +
          (offer.site ? ' over ' + offer.site : '') +
          '.',
      });
    return error;
  }
  if (c.type === 'decline') {
    if (side === 'player' && s.proposal) {
      remember(s, {
        kind: 'decline',
        audience: 'veyra',
        text: 'You declined Veyra’s ' + s.proposal.type + ' proposal.',
      });
      s.proposal = null;
    }
    return null;
  }
  if (c.type === 'surrender') {
    finish(s, other(side));
    return null;
  }
  return 'Unknown command.';
}
function finish(s: State, winner: State['winner']) {
  if (s.winner) return;
  s.winner = winner;
  emit(s, {
    type: 'end',
    text:
      winner === 'player'
        ? 'The crown is yours.'
        : winner === 'enemy'
          ? 'The queen holds the realm.'
          : 'Neither ruler claims the crown.',
  });
}
function move(u: Unit, dt: number) {
  const point = u.path[0];
  if (!point) {
    u.moving = false;
    return;
  }
  const d = distance(u, point),
    step = STATS[u.kind].speed * dt;
  const next =
    d <= step
      ? point
      : { x: u.x + ((point.x - u.x) / d) * step, z: u.z + ((point.z - u.z) / d) * step };
  if (!walkable(next)) {
    u.path = route(u, u.orders[0]?.pos ?? u.path.at(-1)!);
    u.moving = false;
    return;
  }
  u.facing = Math.atan2(point.x - u.x, point.z - u.z);
  u.moving = true;
  if (d <= step) {
    u.x = point.x;
    u.z = point.z;
    u.path.shift();
  } else {
    u.x += ((point.x - u.x) / d) * step;
    u.z += ((point.z - u.z) / d) * step;
  }
  if (!u.path.length) {
    u.orders.shift();
    if (u.orders.length) u.path = route(u, u.orders[0].pos);
  }
}
function unitsTick(s: State) {
  const peace =
    s.options.practice || s.pact?.kind === 'truce' || restricted(s, 'peace', 'player', 'both');
  const crowns = new Map(s.sites.filter((t) => t.kind === 'seat').map((t) => [t.id, t.owner]));
  const hits = new Map<string, { amount: number; side: Side }>();
  const positions = new Map(s.units.map((u) => [u.id, { x: u.x, z: u.z }]));
  const at = (u: Unit) => positions.get(u.id)!;
  for (const u of s.units) {
    if (u.hp <= 0) continue;
    u.cooldown = Math.max(0, u.cooldown - DT);
    u.moving = false;
    u.attackTarget = null;
    let order: Order | undefined = u.orders[0];
    if (
      order?.automatic &&
      !s.units.some((v) => v.id === order!.target && v.hp > 0 && distance(u, v) < 12)
    ) {
      u.orders = [];
      u.path = [];
      order = undefined;
    }
    const forcedMove = order?.type === 'move';
    const enemies = s.units.filter((v) => v.side !== u.side && v.hp > 0);
    const target =
      !peace && !forcedMove
        ? enemies
            .filter((v) => distance(at(u), at(v)) <= STATS[u.kind].range)
            .sort(
              (a, b) => distance(at(u), at(a)) - distance(at(u), at(b)) || a.id.localeCompare(b.id),
            )[0]
        : undefined;
    const fort =
      !peace && !forcedMove && !target
        ? s.sites.find(
            (t) =>
              t.kind === 'keep' &&
              t.owner === other(u.side) &&
              distance(t, at(u)) < STATS[u.kind].range + 3.5,
          )
        : undefined;
    const victim = target ?? fort;
    if (victim) {
      u.attackTarget = victim.id;
      u.facing = Math.atan2(victim.x - u.x, victim.z - u.z);
      if (u.cooldown <= 0) {
        const strength = 0.35 + (0.65 * u.hp) / u.maxHp;
        const damage =
          STATS[u.kind].damage *
          (fort && u.kind === 'warden' ? 2.5 : 1) *
          (fort && crowns.get('redreach') === u.side ? 1.35 : 1) *
          strength;
        if (u.kind === 'kiln' && target)
          for (const other of enemies) {
            if (
              other.id === target.id ||
              distance(at(target), at(other)) > (crowns.get('glasscourt') === u.side ? 4.8 : 3.5)
            )
              continue;
            hits.set(other.id, {
              amount: (hits.get(other.id)?.amount ?? 0) + damage * 0.55,
              side: u.side,
            });
            other.lastHit = s.tick;
          }
        const previous = hits.get(victim.id);
        hits.set(victim.id, { amount: (previous?.amount ?? 0) + damage, side: u.side });
        u.cooldown = STATS[u.kind].cooldown;
        if (target) target.lastHit = s.tick;
        emit(s, {
          type: u.kind === 'kiln' ? 'arrow' : 'hit',
          side: u.side,
          pos: { x: u.x, z: u.z },
          target: victim.id,
          amount: damage,
        });
      }
    } else {
      if (!peace && !order && u.kind !== 'kiln' && s.tick % 10 === 0) {
        const nearby = enemies
          .filter((v) => distance(at(u), at(v)) < 10)
          .sort((a, b) => distance(at(u), at(a)) - distance(at(u), at(b)))[0];
        if (nearby) {
          const pos = { ...at(nearby) };
          u.orders = [{ type: 'attack', pos, target: nearby.id, automatic: true }];
          u.path = route(u, pos);
        }
      }
      if (order?.target && s.tick % 10 === 0) {
        const chased =
          s.units.find((v) => v.id === order.target && v.hp > 0) ??
          s.sites.find((t) => t.id === order.target);
        if (chased) {
          order.pos = positions.get(chased.id) ?? { x: chased.x, z: chased.z };
          u.path = route(u, order.pos);
        }
      }
      move(u, DT * (crowns.get('elderfen') === u.side ? 1.18 : 1));
    }
    const home = s.sites.find(
      (t) =>
        (t.kind === 'keep' || t.id.startsWith('camp-')) && t.owner === u.side && distance(t, u) < 8,
    );
    if (home && distance(u, home) < 8 && !u.attackTarget && s.tick - u.lastHit > 40)
      u.hp = Math.min(u.maxHp, u.hp + (crowns.get('saltmere') === u.side ? 1 : 0.5));
  }
  // Resolve one fixed step simultaneously. Array order must not decide who
  // gets a full-strength strike or whether a lethal retaliation happens.
  for (const [id, hit] of hits) {
    const unit = s.units.find((u) => u.id === id),
      victim = unit ?? s.sites.find((t) => t.id === id);
    if (!victim) continue;
    victim.hp = Math.max(0, victim.hp - hit.amount);
    if (!victim.hp && unit) {
      s.kills[hit.side]++;
      s.losses[unit.side]++;
      emit(s, { type: 'death', side: unit.side, pos: { x: unit.x, z: unit.z }, target: unit.id });
    }
  }
  const fallen = s.sites.filter((t) => t.kind === 'keep' && t.hp <= 0);
  if (fallen.length)
    finish(s, fallen.length === 2 ? 'draw' : fallen[0].owner === 'player' ? 'enemy' : 'player');
  s.units = s.units.filter((u) => u.hp > 0);
  // Friendly squads spread naturally within the playable valley.
  for (let i = 0; i < s.units.length; i++)
    for (let j = i + 1; j < s.units.length; j++) {
      const a = s.units[i],
        b = s.units[j],
        d = distance(a, b);
      if (a.side !== b.side || d >= 1.5) continue;
      const dx = d > 0.001 ? (a.x - b.x) / d : 1,
        dz = d > 0.001 ? (a.z - b.z) / d : 0;
      const n = (1.5 - d) * 0.12;
      const pa = { x: a.x + dx * n, z: a.z + dz * n },
        pb = { x: b.x - dx * n, z: b.z - dz * n };
      if (walkable(pa)) {
        a.x = pa.x;
        a.z = pa.z;
      }
      if (walkable(pb)) {
        b.x = pb.x;
        b.z = pb.z;
      }
    }
}
function sitesTick(s: State) {
  for (const side of ['player', 'enemy'] as const)
    s.gold[side] = Math.min(999, s.gold[side] + income(s, side) * DT);
  for (const side of ['player', 'enemy'] as const) {
    const held = s.sites.filter((site) => site.owner === side);
    s.timber[side] = Math.min(
      250,
      s.timber[side] + DT * held.filter((t) => t.kind === 'mill').length * 0.8,
    );
    s.stone[side] = Math.min(
      250,
      s.stone[side] +
        DT * held.filter((t) => t.kind === 'quarry').length * 0.65 +
        DT * held.filter((t) => t.charter === 'foundry').length * 1.5,
    );
  }
  for (const site of s.sites) {
    if (site.kind === 'keep' && site.owner !== 'neutral') {
      const side = site.owner;
      if (site.queue.length) {
        site.training -=
          DT *
          (s.sites.some((t) => t.id === 'highmere' && t.owner === side) ? 1.2 : 1) *
          (s.sites.some((t) => t.kind === 'forge' && t.owner === side) ? 1.25 : 1);
        if (site.training <= 0) {
          const u = spawn(s, side, site.queue.shift()!, {
            x: site.x + (side === 'player' ? 5 : -5),
            z: site.z + ((s.nextId % 3) - 1) * 2,
          });
          u.orders.push({ type: 'attack', pos: { ...site.rally } });
          u.path = route(u, site.rally);
          site.training = site.queue.length ? STATS[site.queue[0]].train : 0;
        }
      }
      if (
        !s.options.practice &&
        s.tick % 20 === 0 &&
        s.pact?.kind !== 'truce' &&
        !restricted(s, 'peace', 'player', 'both')
      ) {
        const enemy = s.units.find((u) => u.side !== side && u.hp > 0 && distance(u, site) < 12);
        if (enemy) {
          enemy.hp = Math.max(0, enemy.hp - 14);
          enemy.lastHit = s.tick;
          emit(s, { type: 'arrow', side, pos: { x: site.x, z: site.z }, target: enemy.id });
          if (!enemy.hp) {
            s.kills[side]++;
            s.losses[enemy.side]++;
            emit(s, {
              type: 'death',
              side: enemy.side,
              pos: { x: enemy.x, z: enemy.z },
              target: enemy.id,
            });
            s.units = s.units.filter((u) => u.hp > 0);
          }
        }
      }
      continue;
    }

    if (s.pact?.kind === 'truce' || restricted(s, 'peace', 'player', 'both')) continue;
    const nearby = s.units.filter((u) => distance(u, site) < 5);
    const p = nearby.filter((u) => u.side === 'player').length,
      e = nearby.length - p;
    if (!!p === !!e) {
      site.capture = Math.max(0, site.capture - DT * 0.5);
      if (!site.capture) site.capturing = null;
      continue;
    }
    const side: Side = p ? 'player' : 'enemy';
    if (site.owner === side || restricted(s, 'protect', side, site.id)) {
      site.capture = Math.max(0, site.capture - DT);
      continue;
    }
    if (site.capturing !== side) {
      site.capture = 0;
      site.capturing = side;
    }
    if (s.pact?.kind === 'pledge' && s.pact.site === site.id && side === 'player')
      breakPact(s, 'player');
    site.capture +=
      (nearby.some((u) => u.kind === 'moth') ? 2 : 1) *
      DT *
      Math.min(1.5, 0.75 + nearby.length * 0.25);
    if (site.capture >= 8) {
      if (side === 'player')
        remember(s, {
          kind: 'capture',
          audience: 'all',
          region: territory(site),
          text: 'Your army took ' + site.name + '.',
        });
      site.owner = side;
      if (site.kind === 'seat') {
        annex(site, s.sites);
        const court = s.courts[site.id as keyof typeof s.courts];
        court.relations = Math.max(
          15,
          Math.min(85, court.relations + (side === 'player' ? -22 : 5)),
        );
      }
      site.capture = 0;
      site.capturing = null;
      s.gold[side] += 20;
      emit(s, {
        type: 'capture',
        side,
        target: site.id,
        pos: { x: site.x, z: site.z },
        text: `${site.name} ${side === 'player' ? 'secured' : 'taken by the queen'}.`,
      });
    }
  }
  if (s.options.practice) return;
  for (const side of ['player', 'enemy'] as const) {
    const kingdoms = s.sites.filter((t) => t.kind === 'seat' && t.owner === side).length;
    s.score[side] = kingdoms >= 3 ? Math.round((s.score[side] + DT) * 10) / 10 : 0;
  }
}
export function step(s: State, ticks = 1): State {
  for (let i = 0; i < ticks && !s.winner; i++) {
    s.tick++;
    diplomacyTick(s);
    for (const court of Object.values(s.courts))
      if (court.draft && s.tick >= court.draft.expires) court.draft = null;
    if (s.draft && s.tick >= s.draft.expires) {
      s.draft = null;
      say(s, 'My seal has expired on that draft.');
    }
    if (s.agreements.length) tickAgreements(s, command);
    if (s.options.ai && s.tick >= s.ai.nextPlan) {
      for (const c of rivalOrders(s)) command(s, 'enemy', c, false);
      s.ai.nextPlan = s.tick + 50;
      if (s.tick >= s.ai.nextVoice && !s.pact) {
        const site = s.sites.find((t) => t.id === s.ai.target);
        say(
          s,
          s.score.player > s.score.enemy + 35
            ? 'Your third kingdom is the one I need to take.'
            : s.score.enemy > s.score.player + 35
              ? 'I hold the majority. You have only seconds to break it.'
              : `My soldiers are moving on ${site?.name ?? 'the seats'}. Meet them, or yield the ground.`,
        );
        s.ai.nextVoice = s.tick + 450;
      }
    }
    unitsTick(s);
    if (s.winner) break;
    sitesTick(s);
    if (s.tick % 50 === 0) observe(s);
    if (s.options.director) runDirector(s);
    if (
      !s.options.practice &&
      (s.score.player >= SCORE_TO_WIN || s.score.enemy >= SCORE_TO_WIN || s.tick >= LIMIT)
    )
      finish(
        s,
        Math.abs(s.score.player - s.score.enemy) < 0.01
          ? 'draw'
          : s.score.player > s.score.enemy
            ? 'player'
            : 'enemy',
      );
  }
  return s;
}
export type Replay = {
  version: 3 | 4 | 5;
  priorMemory?: MemoryEntry[];
  seed: number;
  options: State['options'];
  ticks: number;
  commands: State['journal'];
};
export const exportReplay = (s: State): Replay => ({
  version: 5,
  priorMemory: s.memory.notes.slice(0, s.memory.prior),
  seed: s.seed,
  options: s.options,
  ticks: s.tick,
  commands: structuredClone(s.journal),
});
export function replay(data: Replay): State {
  if (Number(data.version) === 2) throw new Error('Sunward Vale replays require build f63e17d.');
  if (Number(data.version) === 1)
    throw new Error('River map replays require the original build (5a898e6).');
  if (
    (data.version !== 3 && data.version !== 4 && data.version !== 5) ||
    !Number.isInteger(data.ticks) ||
    data.ticks < 0 ||
    data.ticks > LIMIT ||
    !Array.isArray(data.commands) ||
    data.commands.length > 50000
  )
    throw new Error('Invalid replay.');
  const s = createState(
    data.seed,
    data.version === 5
      ? data.options
      : {
          ...data.options,
          legacyMemory: true,
          ...(data.version === 3 ? { legacyLetters: true } : {}),
        },
    data.version === 5 ? data.priorMemory : [],
  );
  let index = 0;
  for (let tick = 0; tick <= data.ticks; tick++) {
    while (data.commands[index]?.tick === tick) {
      const row = data.commands[index++];
      command(s, row.side, row.command);
    }
    if (tick < data.ticks) step(s);
  }
  if (index !== data.commands.length) throw new Error('Replay commands are out of order.');
  return s;
}
