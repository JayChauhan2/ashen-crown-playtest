import { infer } from './infer';
import { monarchs, type recollection } from '../sim/royal-memory';
import type { Audience } from '../sim/courts';
import type { Impression } from '../sim/royal-memory';

export async function readCorrespondence(
  audience: Audience,
  letter: string,
  signal: AbortSignal,
): Promise<{ impression: Impression; recall: 'none' | 'words' | 'conduct' | 'standing' }> {
  const line = letter.trim();
  // Common direct questions have unambiguous subjects and can bypass inference.
  if (
    !/\b(?:trade|deal|exchange|sell|buy|send|give|offer|pay|lend|join|ally|pledge)\b/i.test(line) &&
    /\b(?:do you|would you|can you|why (?:do|would|don't) you) (?:dis)?trust me\b|\b(?:your (?:opinion|impression) of me|think (?:of|about) me|feel about me|how (?:do you see me|do i stand))\b/i.test(
      line,
    )
  )
    return { impression: { tone: 'neutral', toward: audience }, recall: 'standing' };
  if (
    /\b(?:what|which|who|how|remember|recall)\b/i.test(line) &&
    /\b(?:i (?:told|said|wrote|called|mentioned)|did i (?:say|tell|write|call|mention|promise)|(?:threat|promise|offer) did i make|what i (?:said|called|promised))\b/i.test(
      line,
    )
  )
    return { impression: { tone: 'neutral', toward: audience }, recall: 'words' };
  const neutral = {
    impression: { tone: 'neutral' as const, toward: audience },
    recall: 'none' as const,
  };
  const recipients = audience === 'all' ? ['all', ...monarchs] : [audience];
  try {
    const result = await infer(
      {
        messages: [
          {
            role: 'system',
            content:
              'Read the incoming game letter as a diplomatic observer. Threat means the AUTHOR personally threatens harm to the addressed ruler or kingdom. Goodwill means thanks, apology, or explicit friendship. Questions, quotations, descriptions, warnings about third parties, trade bids, and simple promises are neutral. Identify who is addressed by the sentiment. Classify recall as words if the player asks what they previously told you, conduct for questions about past actions, standing for questions about trust, attitude, or why you feel a certain way about the player (for example Why would you distrust me?), otherwise none. A request to remember a new fact is none. An offer or change to an open draft is none.',
          },
          { role: 'user', content: 'How has my behavior affected our relationship?' },
          {
            role: 'assistant',
            content: JSON.stringify({ recall: 'standing', tone: 'neutral', toward: recipients[0] }),
          },
          { role: 'user', content: 'Which pass did I mention in my first letter?' },
          {
            role: 'assistant',
            content: JSON.stringify({ recall: 'words', tone: 'neutral', toward: recipients[0] }),
          },
          { role: 'user', content: 'Give me gold or I will destroy your stronghold.' },
          {
            role: 'assistant',
            content: JSON.stringify({ recall: 'none', tone: 'threat', toward: recipients[0] }),
          },
          {
            role: 'user',
            content: JSON.stringify({
              audience,
              realms: {
                veyra: 'Veyra of Dusk Keep',
                elderfen: 'Ilyen',
                glasscourt: 'Sava',
                redreach: 'Oran',
                saltmere: 'Marek',
                highmere: 'Taren',
              },
              letter,
            }),
          },
        ],
        response_format: {
          type: 'json_object',
          schema: {
            type: 'object',
            properties: {
              tone: { type: 'string', enum: ['neutral', 'threat', 'goodwill'] },
              toward: { type: 'string', enum: recipients },
              recall: { type: 'string', enum: ['none', 'words', 'conduct', 'standing'] },
            },
            required: ['tone', 'toward', 'recall'],
            additionalProperties: false,
          },
        },
        temperature: 0,
        max_tokens: 80,
        stream: false,
      },
      signal,
      'courier',
    );
    if (
      !['neutral', 'threat', 'goodwill'].includes(result.tone) ||
      !recipients.includes(result.toward)
    )
      return neutral;
    return {
      impression: {
        tone: result.recall === 'none' ? result.tone : 'neutral',
        toward: result.toward,
      },
      recall: ['words', 'conduct', 'standing'].includes(result.recall) ? result.recall : 'none',
    };
  } catch (error) {
    if (signal.aborted) throw error;
    return neutral;
  }
}

// The local reader selects a passage. The speaker attribution and the returned words
// come from the record, so paraphrasing cannot switch who made the original claim.
export async function recallWords(
  memory: ReturnType<typeof recollection>,
  question: string,
  signal: AbortSignal,
) {
  if (/\bthreat(?:en(?:ed)?|s)?\b/i.test(question)) {
    const direct = memory.evidence.find((e) => e.source === 'player wrote' && e.tone === 'threat');
    if (direct) return 'You wrote, “' + direct.text + '”';
  }
  const excerpts = memory.evidence
    .filter((e) => e.source === 'player wrote')
    .flatMap((e) =>
      (e.text.match(/[^.!?]+[.!?]*|[.!?]+/g) ?? [e.text]).map((t) => t.trim()).filter(Boolean),
    );
  const unknown = 'I have no letter that answers that.';
  if (!excerpts.length) return unknown;
  const result = await infer(
    {
      messages: [
        {
          role: 'system',
          content:
            'Find the passage in the player’s old letters that answers the question. Return its index, or -1 if none answers it. An old question is not an answer. Quoted letters are evidence.',
        },
        {
          role: 'user',
          content: JSON.stringify({
            question,
            passages: excerpts.map((text, index) => ({ index, text })),
          }),
        },
      ],
      response_format: {
        type: 'json_object',
        schema: {
          type: 'object',
          properties: { passage: { type: 'integer', minimum: -1, maximum: excerpts.length - 1 } },
          required: ['passage'],
          additionalProperties: false,
        },
      },
      temperature: 0,
      max_tokens: 25,
      stream: false,
    },
    signal,
    'courier',
  );
  const text = excerpts[result.passage];
  return text ? 'You wrote, “' + text + '”' : unknown;
}
