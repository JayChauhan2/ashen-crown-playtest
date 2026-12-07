import { recollection } from '../sim/royal-memory';
import { correspondent, courtStatus, holdings, visibleLetter } from '../sim/courts';
import { infer } from './infer';
import { describe, operations, type Term } from '../sim/treaties';

import type { State } from '../sim/types';

export async function reviewLetter(s: State, message: string, signal: AbortSignal) {
  const choices = (values: readonly string[]) => ({ type: 'string', enum: values });
  const bounded = (minimum: number, maximum: number) => ({ type: 'integer', minimum, maximum });
  const titles = s.sites.map((t) => t.id);
  const fields = {
    op: choices(operations),
    from: choices(['Human', 'Veyra']),
    item: choices([
      'gold',
      'timber',
      'stone',
      'both',
      'warden',
      'kiln',
      'moth',
      'commander',
      'camp',
      'market',
      'foundry',
      ...titles,
    ]),
    amount: bounded(1, 999),
    after: bounded(0, 300),
    every: bounded(0, 120),
    times: bounded(1, 12),
    whenOwned: choices(['always', ...titles]),
  };
  const schema = {
    type: 'object',
    properties: {
      decision: choices(['offer', 'discuss', 'refuse']),
      terms: {
        type: 'array',
        maxItems: 8,
        items: {
          type: 'object',
          properties: fields,
          required: Object.keys(fields),
          additionalProperties: false,
        },
      },
      reply: { type: 'string' },
    },
    required: ['decision', 'terms', 'reply'],
    additionalProperties: false,
  };
  const system = `You are Veyra, exchanging letters with another ruler in a real-time strategy game. Answer the LAST user message in at most two sentences. Speak as yourself, not as the player. Be concrete and conversational. For a feasible exchange use decision "offer" and attach binding terms. Consider your mood and relative strength. You can counter or decline if a deal hurts your position. For general conversation, unsupported actions or unclear requests use "discuss", no terms. "refuse" withdraws a proposal. Never promise an action outside the attached terms.
Each term is {op,from,item,amount}. "Human" is the author of the incoming letter. "Veyra" is its recipient. In a letter from Human, I/my = Human, you/your = Veyra. Pay means GIVE goods, so barter has two pay clauses with OPPOSITE payers. Keep amounts and payment directions intact. A revision replaces the complete draft: change only the requested clauses.
Available operations:
pay: from gives amount of item (gold/timber/stone) to the other ruler.
transfer: from hands over an existing warden, kiln or moth company at signing. Amount is companies. Consult both armies.
cede: from gives site item to the other ruler, amount 1. Keeps cannot be sold.
peace: both armies cease fighting and claiming land for amount seconds, item both, from Veyra. If unspecified suggest 30 seconds.
protect: from will leave site item unclaimed for amount seconds.
limit-recruitment / limit-building: from suspends a company or building type for amount seconds.
deploy: from sends amount companies to site item.
train: from queues one company. build-market / build-foundry: construct in an owned capital, amount 1.
For EACH term fill in after (seconds before it starts; 0 for immediate), every (interval seconds; 0 for one delivery), times (number of deliveries; normally 1), whenOwned (site id for explicit ownership condition; otherwise always). If the human writes 'if you still own X in N seconds', the term you owe MUST have after=N and whenOwned=X. Conditions apply only to the clause they modify. An upfront payment is unconditional: after=0,every=0,times=1,whenOwned=always. Never charge the sender both sides of an exchange.
Company IDs warden=Stonebinders, kiln=Kiln crews, moth=Lantern moths, commander=Commander. Building IDs camp/market/foundry.
For example, "I can send 4 gold if you send 2 stone" means [{"op":"pay","from":"Human","item":"gold","amount":4},{"op":"pay","from":"Veyra","item":"stone","amount":2}]. Discuss unsupported policies honestly. Never invent events, goods or demands unrelated to the letter.`;
  const context = {
    yourStock: {
      gold: Math.floor(s.gold.enemy),
      timber: Math.floor(s.timber.enemy),
      stone: Math.floor(s.stone.enemy),
    },
    theirStock: {
      gold: Math.floor(s.gold.player),
      timber: Math.floor(s.timber.player),
      stone: Math.floor(s.stone.player),
    },
    situation: courtStatus(s, 'veyra'),
    memory: recollection(s, 'veyra', message),
    armies: {
      sender: holdings(s, 'veyra', 'player').companies,
      queen: holdings(s, 'veyra', 'enemy').companies,
    },
    trust: s.trust,
    sites: s.sites.map((t) => t.id + '=' + t.owner),
    recentEvents: s.events
      .filter((e) => ['capture', 'pact-broken'].includes(e.type))
      .slice(-2)
      .map((e) => e.text),
    signed: s.agreements.map((a) => a.terms.map((t) => describe(s, t))),
    currentDraft:
      s.draft?.terms.map((t) => ({ ...t, from: t.from === 'enemy' ? 'Veyra' : 'Human' })) ?? [],
  };
  const history = s.events
    .filter((e) => e.type === 'speech' && visibleLetter(e, 'veyra'))
    .slice(-8)
    .map((e) => ({
      role: e.side === 'player' ? ('user' as const) : ('assistant' as const),
      content:
        e.audience === 'all'
          ? 'At the public council, ' + correspondent(e) + ' wrote: ' + e.text
          : (e.text ?? ''),
    }));
  type ModelTerm = Omit<Term, 'from'> & { from: 'Human' | 'Veyra' };
  let result = await infer(
    {
      messages: [
        { role: 'system', content: system + '\nCurrent game facts: ' + JSON.stringify(context) },
        ...history,
        { role: 'user', content: 'From Human to Queen Veyra: ' + message },
      ],
      response_format: { type: 'json_object', schema },
      temperature: 0,
      max_tokens: 1500,
      stream: false,
    },
    signal,
    'courier',
  );
  if (
    result.decision === 'offer' &&
    Array.isArray(result.terms) &&
    result.terms.some(
      (t: Term) => t.after || (t.whenOwned && t.whenOwned !== 'always') || (t.times ?? 1) > 1,
    )
  ) {
    result = await infer(
      {
        messages: [
          {
            role: 'system',
            content:
              system +
              '\nYou are proofreading an unsealed draft against the original letter. Check each obligation independently: who pays, who receives, which clause is conditional, which is unconditional or due now. Correct mistakes. If the requested trigger cannot be represented, ask for clarification with empty terms. Return the full final decision, terms, reply.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              incomingLetter: message,
              previousDraft: context.currentDraft,
              unsealedDraft: result,
            }),
          },
        ],
        response_format: { type: 'json_object', schema },
        temperature: 0,
        max_tokens: 1500,
        stream: false,
      },
      signal,
      'courier',
    );
  }
  if (
    !['offer', 'discuss', 'refuse'].includes(result.decision) ||
    !Array.isArray(result.terms) ||
    typeof result.reply !== 'string' ||
    !result.reply.trim() ||
    (result.decision === 'offer' && !result.terms.length)
  )
    throw Error('Incomplete letter');
  const terms: Term[] = (result.decision === 'offer' ? result.terms : []).map((t: ModelTerm) => ({
    ...t,
    from: t.from === 'Human' ? 'player' : 'enemy',
    whenOwned: t.whenOwned === 'always' ? undefined : t.whenOwned,
  })) as Term[];
  // Preserve the stated speaker and duration on a single, explicit unilateral promise.
  const duration = message.match(/\bfor (\d+) seconds?[.!]?$/i);
  if (
    terms.length === 1 &&
    duration &&
    /^I (?:promise|pledge|agree) to\b/i.test(message.trim()) &&
    ['protect', 'limit-recruitment', 'limit-building'].includes(terms[0].op) &&
    !/\b(if|after|unless|starting|when)\b/i.test(message)
  ) {
    Object.assign(terms[0], { from: 'player', amount: Number(duration[1]), after: 0 });
  }
  return {
    type: 'letter' as const,
    message,
    reply: result.reply.trim(),
    terms,
    withdraw: result.decision === 'refuse',
  };
}
