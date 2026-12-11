// OpenAI (env OPENAI_API_KEY, optional OPENAI_MODEL) for the content engine's writing help. Structured JSON
// output only, so the result always fits the composer. Plain fetch, no SDK. Drafts only: Naufal edits and
// publishes; nothing here posts or sends anything.

export const aiReady = () => !!process.env.OPENAI_API_KEY;
// gpt-4.1-mini: faithful to the source and needs no org verification (gpt-5 models do). Override with OPENAI_MODEL.
const MODEL = () => process.env.OPENAI_MODEL ?? 'gpt-4.1-mini';

export async function aiJSON<T>(system: string, user: string, name: string, schema: Record<string, unknown>, model = MODEL()): Promise<T> {
  if (!aiReady()) throw new Error('OPENAI_API_KEY is not set');
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      response_format: { type: 'json_schema', json_schema: { name, strict: true, schema } },
    }),
  });
  const b = await res.json() as { choices?: { message?: { content?: string; refusal?: string } }[]; error?: { message?: string } };
  if (!res.ok) throw new Error(`OpenAI → ${res.status}: ${b.error?.message ?? ''}`.trim());
  const msg = b.choices?.[0]?.message;
  if (msg?.refusal) throw new Error(`OpenAI declined: ${msg.refusal}`);
  if (!msg?.content) throw new Error('OpenAI returned nothing');
  return JSON.parse(msg.content) as T;
}

/** One web-search question (OpenAI Responses API, web_search tool), answered as JSON. A few cents a call. */
export async function aiSearchJSON<T>(question: string, name: string, schema: Record<string, unknown>): Promise<T> {
  if (!aiReady()) throw new Error('OPENAI_API_KEY is not set');
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: MODEL(), tools: [{ type: 'web_search_preview' }], input: question, text: { format: { type: 'json_schema', name, strict: true, schema } } }),
  });
  const b = await res.json() as { output?: { type: string; content?: { type: string; text?: string }[] }[]; error?: { message?: string } };
  if (!res.ok) throw new Error(`OpenAI search → ${res.status}: ${b.error?.message ?? ''}`.trim());
  const text = b.output?.filter((o) => o.type === 'message').flatMap((o) => o.content ?? []).find((c) => c.type === 'output_text')?.text;
  if (!text) throw new Error('OpenAI search returned nothing');
  return JSON.parse(text) as T;
}

/**
 * Speech-to-text for the content composer. The browser pulls the audio out of the video (16 kHz mono WAV,
 * lib/speechAudio.ts) and uploads it to the private Blob store; this reads it, sends it to OpenAI and deletes it.
 * gpt-4o-mini-transcribe: about $0.003 a minute. OpenAI takes files up to 25 MB (about 13 minutes of this WAV).
 */
export async function transcribeBlob(path: string): Promise<string> {
  if (!aiReady()) throw new Error('OPENAI_API_KEY is not set');
  const { get, del } = await import('@vercel/blob');
  try {
    const blob = await get(path, { access: 'private', useCache: false });
    if (!blob || blob.statusCode !== 200) throw new Error('The audio upload has gone. Try again.');
    const audio = await new Response(blob.stream).blob();
    const form = new FormData();
    form.append('file', new File([audio], 'audio.wav', { type: 'audio/wav' }));
    form.append('model', process.env.OPENAI_TRANSCRIBE_MODEL ?? 'gpt-4o-mini-transcribe');
    form.append('response_format', 'json');
    const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body: form,
    });
    const b = await res.json().catch(() => ({})) as { text?: string; error?: { message?: string } };
    if (!res.ok) throw new Error(`OpenAI transcription → ${res.status}: ${b.error?.message ?? ''}`.trim());
    return (b.text ?? '').trim();
  } finally {
    await del(path).catch(() => {});
  }
}
