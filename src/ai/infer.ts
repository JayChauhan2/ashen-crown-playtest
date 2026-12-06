let browserEngine: Awaited<typeof import('./browser-model').engine> | undefined;
if (
  typeof location !== 'undefined' &&
  location.search.includes('inference=webgpu') &&
  navigator.gpu
)
  void import('./browser-model')
    .then(async (mod) => {
      browserEngine = await mod.engine;
    })
    .catch(() => {});
type Request = {
  messages: readonly { role: 'system' | 'user' | 'assistant'; content: string }[];
  temperature: number;
  max_tokens: number;
  response_format: { type: 'json_object'; schema: object };
  stream: false;
};
export async function infer(
  body: Request,
  signal: AbortSignal,
  channel: 'strategy' | 'courier' = 'strategy',
) {
  let content: string | null;
  if (
    channel === 'strategy' &&
    location.search.includes('inference=webgpu') &&
    navigator.gpu &&
    browserEngine
  ) {
    const result = await browserEngine.chat.completions.create({
      messages: [...body.messages],
      temperature: body.temperature,
      max_tokens: body.max_tokens,
      response_format: { type: 'json_object', schema: JSON.stringify(body.response_format.schema) },
    });
    content = result.choices[0].message.content;
  } else {
    const response = await fetch(channel === 'courier' ? '/courier/infer' : '/council/infer', {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw Error('Council unavailable');
    content = (await response.json()).choices[0].message.content;
  }
  signal.throwIfAborted();
  return JSON.parse(content ?? '');
}
