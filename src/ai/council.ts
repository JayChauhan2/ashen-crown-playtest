import { recollection } from '../sim/royal-memory';
import { correspondent, courtStatus, visibleLetter } from '../sim/courts';
import { councilSites } from '../sim/diplomacy';
import { capitals } from '../sim/kingdoms';
import { frame } from '../sim/intelligence';
import type { State } from '../sim/types';

import { infer } from './infer';
export async function council(s: State, message: string, signal: AbortSignal) {
  const sites = councilSites(s, message).map((site) => site.id);
  const actions = sites.map((id) => 'defend:' + id);
  if (!message) {
    for (const seat of s.sites.filter((t) => t.kind === 'seat')) {
      if (seat.owner === 'enemy' && !seat.charter && s.timber.enemy >= 25 && s.stone.enemy >= 15)
        actions.push('market:' + seat.id, 'foundry:' + seat.id);
      if (
        seat.owner === 'neutral' &&
        !seat.capture &&
        !s.pact &&
        s.gold.enemy >= 150 &&
        s.timber.enemy >= 20 &&
        !s.units.some((u) => u.side === 'player' && Math.hypot(u.x - seat.x, u.z - seat.z) < 10)
      )
        actions.push('envoy:' + seat.id);
    }
  }
  const observation = {
    battlefield: frame(s),
    kingdoms: capitals.map((c) => [c.name, c.benefit]),
    treasury: { gold: s.gold, timber: s.timber, stone: s.stone },
    victory: 'Hold three capitals for 45 seconds',
    situation: courtStatus(s, 'veyra'),
    memory: recollection(s, 'veyra', message || 'attack capture broken'),
    trust: s.trust,
    player: s.model,
    agreement: s.pact,
    offer: s.proposal,
    places: s.sites.map((t) => [t.id, t.name, t.kind, t.owner, t.charter].filter(Boolean)),
    conversation: s.events
      .filter((e) => e.type === 'speech' && visibleLetter(e, 'veyra'))
      .slice(-5)
      .map((e) => [e.audience ?? 'private', correspondent(e), e.text]),
  };
  const body = {
    messages: [
      {
        role: 'system',
        content:
          'Choose a legal strategic action for Veyra based on her mood, holdings, supplies and the race for a majority. Give one short reason.',
      },
      {
        role: 'user',
        content: JSON.stringify({
          observation,
          message: message || 'Review your strategy.',
          actions,
        }),
      },
    ],
    response_format: {
      type: 'json_object',
      schema: {
        type: 'object',
        properties: { action: { type: 'string', enum: actions }, reply: { type: 'string' } },
        required: ['action', 'reply'],
        additionalProperties: false,
      },
    },
    temperature: 0.25,
    max_tokens: 96,
    stream: false,
  } as const;
  const result = await infer(body, signal);
  if (!actions.includes(result.action) || typeof result.reply !== 'string')
    throw Error('Invalid proposal');
  return { action: String(result.action), reply: result.reply.slice(0, 220) as string };
}
