// Pure, dependency-free HTTP transport; call only from server-side code.
export const OPENAI_CHAT_URL = 'https://api.openai.com/v1/chat/completions';
export const OPENAI_DEFAULT_MODEL = 'gpt-6-luna';
export const OPENAI_COMPLEX_MODEL = 'gpt-6.1-terra';
export type OpenAIContent = string | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }>;
export type OpenAIMessage = { role: 'system' | 'user' | 'assistant'; content: OpenAIContent };

export function selectOpenAIModel(values: Array<string | undefined>, fallback = OPENAI_DEFAULT_MODEL) {
  // Existing deployments can still have old provider-specific model overrides.
  return values.map(v => v?.trim()).find(v => v && /^(?:gpt-[a-zA-Z0-9][a-zA-Z0-9._-]*|o[1-9][a-zA-Z0-9._-]*)$/.test(v)) || fallback;
}

export function openAIImage(bytes: Uint8Array, mimeType: string): { type: 'image_url'; image_url: { url: string } } {
  if (!/^image\/(jpeg|png|webp|gif)$/.test(mimeType)) throw new Error('Unsupported image type');
  return { type: 'image_url', image_url: { url: `data:${mimeType};base64,${Buffer.from(bytes).toString('base64')}` } };
}

export interface OpenAIRequest {
  model: string;
  system?: string;
  prompt?: string;
  messages?: OpenAIMessage[];
  maxTokens?: number;
  timeoutMs?: number;
  json?: boolean;
}

export async function requestOpenAIText(input: OpenAIRequest, apiKey: string, fetcher: typeof fetch = fetch) {
  if (!apiKey.trim()) throw new Error('OpenAI API key is not configured');
  if (!/^(?:gpt-[a-zA-Z0-9][a-zA-Z0-9._-]*|o[1-9][a-zA-Z0-9._-]*)$/.test(input.model)) throw new Error('Invalid OpenAI model');
  const messages: OpenAIMessage[] = [
    ...(input.system ? [{ role: 'system' as const, content: input.system }] : []),
    ...(input.messages || (input.prompt != null ? [{ role: 'user' as const, content: input.prompt }] : [])),
  ];
  const response = await fetcher(OPENAI_CHAT_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: input.model,
      messages,
      store: false,
      max_completion_tokens: input.maxTokens ?? 4096,
      // These two current model families support no-reasoning mode for low latency.
      ...(/^(gpt-6-luna|gpt-6\.1-terra)(?:$|-)/.test(input.model) ? { reasoning_effort: 'none' } : {}),
      ...(input.json ? { response_format: { type: 'json_object' } } : {}),
    }),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(input.timeoutMs ?? 25000),
  });
  // Never log provider response bodies (which may include private input).
  if (!response.ok) throw new Error(`OpenAI request failed (HTTP ${response.status})`);
  const data = await response.json() as { choices?: Array<{ finish_reason?: string; message?: { content?: string; refusal?: string } }> };
  const choice = data.choices?.[0];
  if (!choice || choice.message?.refusal || choice.finish_reason !== 'stop' || typeof choice.message?.content !== 'string' || !choice.message.content.trim()) {
    throw new Error('OpenAI returned no complete answer');
  }
  return { text: choice.message.content, finishReason: choice.finish_reason };
}
