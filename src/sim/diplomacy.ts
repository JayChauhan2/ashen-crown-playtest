import { remember } from './royal-memory';
import { annex } from './kingdoms';
import { clamp, other } from './data';
import { emit } from './state';
import type { Side, State } from './types';
export function councilSites(s: State, message: string) {
  const places = s.sites.filter((site) => site.kind !== 'keep');
  const words = new Set(message.toLowerCase().match(/[a-z0-9-]+/g) ?? []);
  const named = places.filter(
    (site) => words.has(site.id) || message.toLowerCase().includes(site.name.toLowerCase()),
  );
  return named.length ? named : places;
}
export function say(s: State, text: string) {
  emit(s, { type: 'speech', side: 'enemy', text });
}
export function breakPact(s: State, side: Side) {
  if (!s.pact) return;
  s.pact = null;
  if (side === 'player') {
    s.trust = clamp(s.trust - 30, 0, 100);
    s.grievance = clamp(s.grievance + 35, 0, 100);
    say(s, 'You broke your word. I will remember that.');
  }
  emit(s, { type: 'pact-broken', side, text: 'The agreement is broken. Combat resumes.' });
}
export function chat(s: State, text: string) {
  const clean = text.trim().slice(0, 400);
  if (!clean) return;
  emit(s, { type: 'speech', side: 'player', text: clean });
  const line = clean.toLowerCase();
  const capital = s.sites.find((t) => t.kind === 'seat' && line.includes(t.id));
  if (capital && /\b(buy|sell|cede|purchase)\b/.test(line)) {
    const holdings = s.sites.filter((t) => t.kind === 'seat' && t.owner === 'enemy').length;
    if (
      capital.owner !== 'enemy' ||
      holdings < 2 ||
      s.trust < 40 ||
      s.pact ||
      capital.capture ||
      s.sites.filter((t) => t.kind === 'seat' && t.owner === 'player').length >= 2
    ) {
      say(
        s,
        capital.owner === 'enemy'
          ? 'I will keep ' + capital.name + '.'
          : 'That kingdom is outside my rule.',
      );
      return;
    }
    s.proposal = {
      id: s.nextId++,
      type: 'cession',
      cost: 180,
      duration: 0,
      site: capital.id,
      expires: s.tick + 250,
    };
    say(s, 'Pay 180 gold and ' + capital.name + ' is yours.');
    return;
  }
  if (/\b(timber|wood|lumber)\b/.test(line)) {
    if (s.timber.enemy < 20) {
      say(s, 'My mills cannot spare a shipment.');
      return;
    }
    s.proposal = {
      id: s.nextId++,
      type: 'timber',
      cost: s.trust < 40 ? 50 : 35,
      duration: 0,
      expires: s.tick + 250,
    };
    say(s, `Twenty timber for ${s.proposal.cost} gold. Shall I send it?`);
    return;
  }
  if (
    /\b(truce|ceasefire|peace|stop fighting|bribe|pay|gold)\b/.test(line) &&
    (s.pact || s.tick < s.truceReady)
  ) {
    say(
      s,
      s.pact
        ? 'We already have an agreement. See it through.'
        : `No more ceasefires for ${Math.ceil((s.truceReady - s.tick) / 10)} seconds. Fight for your ground.`,
    );
    return;
  }
  if (/\b(truce|ceasefire|peace|stop fighting)\b/.test(line)) {
    if (s.pact?.kind === 'truce') {
      say(s, 'We already have a ceasefire. Keep your word.');
      return;
    }
    const cost = s.trust < 35 ? 60 : 0;
    s.proposal = { id: s.nextId++, type: 'truce', cost, duration: 30, expires: s.tick + 250 };
    say(
      s,
      cost
        ? 'Thirty seconds of peace. Sixty gold, after your last betrayal.'
        : 'Thirty seconds. Our armies stop fighting. Do we have an agreement?',
    );
    return;
  }
  if (/\b(bribe|pay|gold)\b/.test(line)) {
    s.proposal = { id: s.nextId++, type: 'bribe', cost: 65, duration: 45, expires: s.tick + 250 };
    say(s, 'Sixty-five gold buys forty-five seconds of peace. Your choice.');
    return;
  }
  if (/\b(pledge|promise|leave|spare)\b/.test(line)) {
    const site = s.sites.find((t) => t.kind === 'seat' && line.includes(t.id));
    if (!site) {
      say(s, 'Which capital will you leave alone?');
      return;
    }
    if (s.pact) {
      say(s, 'Finish our current agreement before making another.');
      return;
    }
    s.pact = { kind: 'pledge', site: site.id, until: s.tick + 450 };
    say(
      s,
      `${site.name}, untouched for forty-five seconds. Keep that promise and I will send you fifty gold.`,
    );
    return;
  }
  if (/\b(threat|destroy|crush|attack|coming|take)\b/.test(line)) {
    const site =
      s.sites.find((t) => line.includes(t.id)) ?? s.sites.find((t) => t.id === 'glasscourt')!;
    s.grievance = clamp(s.grievance + 8, 0, 100);
    s.ai.target = site.id;
    s.ai.nextPlan = s.tick;
    s.ai.doctrine = `Defend ${site.name}`;
    s.ai.focusUntil = s.tick + 300;
    say(s, `Then I will be ready at ${site.name}. Prove it.`);
    return;
  }
  if (/\b(lie|bluff|rumou?r)\b/.test(line)) {
    const site = s.sites.find((t) => t.kind === 'seat' && line.includes(t.id));
    if (site && s.trust >= 35) {
      s.ai.target = site.id;
      s.ai.nextPlan = s.tick;
      s.ai.focusUntil = s.tick + 200;
      s.ai.doctrine = `Investigate ${site.name}`;
      s.trust -= 6;
      say(s, `I will send scouts to ${site.name}. If this is a lie, it will cost you.`);
    } else say(s, 'Your stories need more than words. I am watching your army.');
    return;
  }
  if (/\b(help|how|win|what)\b/.test(line)) {
    say(s, 'Hold three kingdoms for 45 seconds, or destroy my keep. I intend to do the same.');
    return;
  }
  if (s.score.player > s.score.enemy + 30)
    say(s, 'You have the lead. Can you hold it when I split your attention?');
  else if (s.grievance > 30) say(s, 'I remember what you did. Send terms worth considering.');
  else say(s, 'I am listening. Offer peace, name a seat, or make your threat.');
}
export function diplomacyTick(s: State) {
  if (s.proposal && s.tick >= s.proposal.expires) {
    s.proposal = null;
    say(s, 'My offer has expired.');
  }
  if (s.pact && s.tick >= s.pact.until) {
    remember(s, {
      kind: 'kept',
      audience: 'veyra',
      text:
        s.pact.kind === 'pledge'
          ? 'You honored your pledge over ' + s.pact.site + '.'
          : 'You honored the ceasefire with Veyra.',
    });
    if (s.pact.kind === 'pledge') {
      s.gold.player += 50;
      s.trust = clamp(s.trust + 12, 0, 100);
      say(s, 'You kept your word. Fifty gold, as promised.');
    } else {
      s.trust = clamp(s.trust + 5, 0, 100);
      say(s, 'Our ceasefire ends. The seats are contested again.');
    }
    s.pact = null;
  }
}
export function accept(s: State, id: number): string | null {
  const p = s.proposal;
  if (!p || p.id !== id || p.expires <= s.tick) return 'That offer has expired.';
  if (p.type === 'cession') {
    const capital = s.sites.find((t) => t.id === p.site);
    if (
      !capital ||
      capital.owner !== 'enemy' ||
      capital.capture ||
      s.pact ||
      s.trust < 40 ||
      s.sites.filter((t) => t.kind === 'seat' && t.owner === 'enemy').length < 2 ||
      s.sites.filter((t) => t.kind === 'seat' && t.owner === 'player').length >= 2
    ) {
      s.proposal = null;
      return 'The capital is no longer on offer.';
    }
    if (s.gold.player < p.cost) return 'You need 180 gold.';
    s.gold.player -= p.cost;
    s.spent.player += p.cost;
    s.gold.enemy += p.cost;
    capital.owner = 'player';
    annex(capital, s.sites);
    s.proposal = null;
    emit(s, {
      type: 'capture',
      side: 'player',
      target: capital.id,
      pos: { x: capital.x, z: capital.z },
      text: capital.name + ' changed hands by treaty.',
    });
    say(s, 'The treaty is sealed.');
    return null;
  }
  if (p.type === 'timber') {
    if (s.timber.enemy < 20 || s.gold.player < p.cost)
      return 'The shipment needs 20 rival timber and enough gold.';
    s.timber.enemy -= 20;
    s.timber.player += 20;
    s.gold.player -= p.cost;
    s.spent.player += p.cost;
    s.gold.enemy += p.cost;
    s.proposal = null;
    say(s, 'Your timber has arrived.');
    return null;
  }
  if (s.pact || s.tick < s.truceReady) return 'Finish your current agreement first.';
  if (s.gold.player < p.cost) return `You need ${p.cost} gold.`;
  s.gold.player -= p.cost;
  s.gold.enemy += p.cost;
  s.spent.player += p.cost;
  s.pact = { kind: 'truce', until: s.tick + p.duration * 10 };
  s.proposal = null;
  s.truceReady = s.tick + p.duration * 10 + 450;
  for (const u of s.units) {
    u.attackTarget = null;
    if (u.orders[0]?.target) {
      u.orders = [];
      u.path = [];
    }
  }
  emit(s, { type: 'pact', text: `${p.duration} second ceasefire. Captures and combat pause.` });
  say(s, 'Agreed. Our soldiers stand down.');
  return null;
}
export const isEnemy = (side: Side, owner: string) => owner === other(side);
