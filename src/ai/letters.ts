import { readCorrespondence, recallWords } from './read-correspondence';
import { recollection, explainStanding } from '../sim/royal-memory';
import { correspondent, courtStatus, holdings, visibleLetter } from '../sim/courts';
import { reviewLetter } from './review-letter';
import { infer } from './infer';
import { operations, validate, type Term } from '../sim/treaties';
import type { State } from '../sim/types';
export async function letter(s: State, message: string, signal: AbortSignal) {
  const reading = await readCorrespondence('veyra', message, signal);
  const memory = recollection(s, 'veyra', message, false, reading.recall === 'words');
  if (reading.recall === 'words')
    return {
      type: 'letter' as const,
      message,
      reply: await recallWords(memory, message, signal),
      terms: [],
      withdraw: false,
      impression: reading.impression,
    };
  if (reading.recall === 'standing')
    return {
      type: 'letter' as const,
      message,
      reply: explainStanding(s, 'veyra'),
      terms: [],
      withdraw: false,
      impression: reading.impression,
    };
  // This explicit one-sided promise has no unspecified party, amount or condition.
  // Preserve its terms even if the language model would invent a reciprocal pledge.
  const promise = message
    .trim()
    .match(/^I (?:promise|pledge|agree) to leave (.+?) unclaimed for (\d+) seconds?[.!]?$/i);
  if (promise) {
    const site = s.sites.find((t) =>
      [t.name.toLowerCase(), t.id].includes(promise[1].toLowerCase()),
    );
    if (site) {
      const terms: Term[] = [
        { op: 'protect', from: 'player', item: site.id, amount: Number(promise[2]) },
      ];
      if (!validate(s, terms))
        return {
          type: 'letter' as const,
          message,
          reply: 'Put your seal to that promise.',
          terms,
          withdraw: false,
          impression: reading.impression,
        };
    }
  }
  const schema = {
    type: 'object',
    properties: {
      reply: { type: 'string' },
      decision: { type: 'string', enum: ['offer', 'discuss', 'refuse'] },
      clauses: { type: 'array', items: { type: 'string' }, maxItems: 8 },
    },
    required: ['reply', 'decision', 'clauses'],
    additionalProperties: false,
  };
  const format = (t: Term) =>
    [
      t.from === 'player' ? 'sender' : 'queen',
      t.op,
      t.item,
      t.amount,
      t.after ?? 0,
      t.every ?? 0,
      t.times ?? 1,
      t.whenOwned ?? '-',
    ].join(' ');
  const prompt = `You write as Queen Veyra to the player in a fantasy strategy game. The player is the sender. Discuss any subject in a short personal reply. Use your present mood, army balance and holdings to decide your price or refuse. For a treaty, accept, counter, refuse, or ask a question. Never claim powers outside this world. Return the full revised agreement when the sender changes a clause. Represent each binding clause as eight space-separated fields:
PAYER OP TARGET AMOUNT DELAY INTERVAL COUNT CONDITION
PAYER = sender or queen, meaning who gives or acts. OP = transfer (pass ownership of existing field companies to the other ruler, target warden/kiln/moth, amount companies; immediate), pay (gold, stone, timber), cede (a site), peace (both, duration seconds), protect (site, duration), limit-recruitment (company, duration), limit-building (camp/market/foundry, duration), train (company,1), deploy (site,company count), build-market or build-foundry (capital,1).
DELAY = seconds until due, defaults 0. INTERVAL = seconds between payments, defaults 0. COUNT defaults 1. CONDITION is site id if payer must own it when due, otherwise -. Companies: warden=Stonebinders, kiln=Kiln crews, moth=Lantern moths, commander. Only trade resources actually held. Use names in the reply, IDs in the ledger. Unsupported requests: discuss, no clauses. Never add a condition to a clause unless agreed.`;
  const messages: Parameters<typeof infer>[0]['messages'] = [
    { role: 'system', content: prompt },
    { role: 'user', content: 'My kiln crew and 5 gold for one of your Stonebinder companies?' },
    {
      role: 'assistant',
      content: JSON.stringify({
        decision: 'offer',
        reply: 'Send the crew and the gold. My Stonebinders will serve under your banner.',
        clauses: [
          'sender transfer kiln 1 0 0 1 -',
          'sender pay gold 5 0 0 1 -',
          'queen transfer warden 1 0 0 1 -',
        ],
      }),
    },
    { role: 'user', content: 'I can give you 6 timber if you send me 3 stone.' },
    {
      role: 'assistant',
      content: JSON.stringify({
        reply: 'My quarry can spare the stone. Send the timber.',
        decision: 'offer',
        clauses: ['sender pay timber 6 0 0 1 -', 'queen pay stone 3 0 0 1 -'],
      }),
    },
    { role: 'user', content: 'Make that 4 timber from me.' },
    {
      role: 'assistant',
      content: JSON.stringify({
        reply: 'Four timber will do.',
        decision: 'offer',
        clauses: ['sender pay timber 4 0 0 1 -', 'queen pay stone 3 0 0 1 -'],
      }),
    },
    { role: 'user', content: 'Can we stop fighting for 45 seconds?' },
    {
      role: 'assistant',
      content: JSON.stringify({
        reply: 'My companies will stand down for forty-five seconds.',
        decision: 'offer',
        clauses: ['queen peace both 45 0 0 1 -'],
      }),
    },
    {
      role: 'user',
      content:
        'Current holdings, letters and draft for a NEW game: ' +
        JSON.stringify({
          treasuries: {
            sender: [s.gold.player, s.timber.player, s.stone.player].map(Math.floor),
            queen: [s.gold.enemy, s.timber.enemy, s.stone.enemy].map(Math.floor),
          },
          resourceOrder: ['gold', 'timber', 'stone'],
          sites: s.sites.map((t) => [t.id, t.owner, t.kind]),
          situation: courtStatus(s, 'veyra'),
          memory,
          armies: {
            sender: holdings(s, 'veyra', 'player').companies,
            queen: holdings(s, 'veyra', 'enemy').companies,
          },
          trust: s.trust,
          signed: s.agreements.flatMap((a) => a.terms.map(format)),
          recent: s.events
            .filter((e) => e.type === 'speech' && visibleLetter(e, 'veyra'))
            .slice(-6)
            .map((e) => [e.audience ?? 'private', correspondent(e), e.text]),
          draft: s.draft?.terms.map(format) ?? [],
        }) +
        '\nIncoming letter from sender: ' +
        message,
    },
  ];
  const res =
    reading.recall === 'conduct'
      ? { decision: 'discuss', clauses: [], reply: 'I will consult the record.' }
      : await infer(
          {
            messages,
            response_format: { type: 'json_object', schema },
            temperature: 0,
            max_tokens: 900,
            stream: false,
          },
          signal,
          'courier',
        );
  if (
    !['offer', 'discuss', 'refuse'].includes(res.decision) ||
    typeof res.reply !== 'string' ||
    !res.reply.trim() ||
    !Array.isArray(res.clauses) ||
    (res.decision === 'offer' && !res.clauses.length)
  )
    throw Error('Incomplete letter');
  const terms: Term[] = [];
  if (res.decision === 'offer')
    for (const line of res.clauses) {
      const [actor, op, item, amount, after, every, times, site, ...extra] = line
        .trim()
        .split(/\s+/);
      if (!['queen', 'sender'].includes(actor) || !operations.includes(op) || extra.length || !site)
        return { ...(await reviewLetter(s, message, signal)), impression: reading.impression };
      terms.push({
        from: actor === 'queen' ? 'enemy' : 'player',
        op,
        item,
        amount: Number(amount),
        after: Number(after),
        every: Number(every),
        times: Number(times),
        whenOwned: site === '-' ? undefined : site,
      });
    }
  if (terms.length && validate(s, terms))
    return { ...(await reviewLetter(s, message, signal)), impression: reading.impression };
  if (res.decision === 'discuss') {
    const answer = await infer(
      {
        messages: [
          {
            role: 'system',
            content:
              'You are Queen Veyra, replying directly to a neighboring ruler by letter. Write one or two sentences in first person. Speak warmly or sharply as the situation warrants. For questions about the past consult memory.evidence and quote the relevant detail. Distinguish what the player wrote from what they did. Admit when no record answers the question. Ground your answer in the supplied game facts. Only land companies, capitals, field camps, workshops, gold, timber and stone exist. Diplomatic powers are limited to the supplied actions. Explain when the requested effect is unavailable. Never claim an untracked good, route, law or action exists. Ask a precise question if terms are unclear. A conversational reply cannot bind either side.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              letter: message,
              actions: operations,
              situation: courtStatus(s, 'veyra'),
              memory,
              armies: [holdings(s, 'veyra', 'player'), holdings(s, 'veyra', 'enemy')],
              holdings: s.sites.map((t) => [t.name, t.owner]),
              draft: s.draft?.terms.map(format),
              recent: s.events
                .filter((e) => e.type === 'speech' && visibleLetter(e, 'veyra'))
                .slice(-6)
                .map((e) => [e.audience ?? 'private', correspondent(e), e.text]),
            }),
          },
        ],
        response_format: {
          type: 'json_object',
          schema: {
            type: 'object',
            properties: { reply: { type: 'string' } },
            required: ['reply'],
            additionalProperties: false,
          },
        },
        temperature: 0,
        max_tokens: 180,
        stream: false,
      },
      signal,
      'courier',
    );
    if (typeof answer.reply === 'string' && answer.reply.trim()) res.reply = answer.reply;
  }
  return {
    type: 'letter' as const,
    impression: reading.impression,
    message,
    reply: res.reply,
    terms,
    withdraw: res.decision === 'refuse',
  };
}
