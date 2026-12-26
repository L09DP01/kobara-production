import 'server-only';
import { getRuntimeEnvironmentValue as env } from './runtime-env';

export const openAIKey = () => env('OPENAI_API_KEY');
export function openAIModel(variable: string, fallback = 'gpt-6-luna') {
  return env(variable) || env('OPENAI_MODEL') || fallback;
}

type Part = { type: 'text'; text: string } | { type: 'image'; image: Uint8Array; mimeType?: string };
type Message = { role: 'user' | 'assistant'; content: string | Part[] };
export async function generateText(options: {
  model: string; system?: string; prompt?: string; messages?: Message[];
  maxTokens?: number; abortSignal?: AbortSignal; json?: boolean;
}) {
  const key = openAIKey();
  if (!key) throw new Error('OPENAI_NOT_CONFIGURED');
  if (!/^[a-zA-Z0-9._-]+$/.test(options.model)) throw new Error('OPENAI_INVALID_MODEL');
  const input = (options.messages ?? [{ role: 'user' as const, content: options.prompt ?? '' }]).map(message => ({
    role: message.role,
    content: typeof message.content === 'string' ? message.content : message.content.map(part =>
      part.type === 'text' ? { type: 'input_text', text: part.text } :
        { type: 'input_image', image_url: `data:${part.mimeType || 'image/jpeg'};base64,${Buffer.from(part.image).toString('base64')}`, detail: 'auto' }),
  }));
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: options.model, instructions: options.system, input, store: false,
      max_output_tokens: options.maxTokens ?? 4096,
      reasoning: { effort: 'low' },
      ...(options.json ? { text: { format: { type: 'json_object' } } } : {}),
    }),
    signal: options.abortSignal ?? AbortSignal.timeout(45_000), cache: 'no-store',
  });
  if (!response.ok) throw new Error(`OPENAI_HTTP_${response.status}`);
  const result = await response.json() as {
    status?: string; output?: Array<{ type: string; content?: Array<{ type: string; text?: string }> }>;
  };
  const text = (result.output ?? []).filter(item => item.type === 'message')
    .flatMap(item => item.content ?? []).filter(part => part.type === 'output_text').map(part => part.text ?? '').join('');
  if (result.status !== 'completed' || !text.trim()) throw new Error('OPENAI_RESPONSE_INCOMPLETE');
  return { text, finishReason: 'stop' as string };
}

export function documentReviewEnabled() {
  return env('OPENAI_KYC_DOCUMENT_REVIEW_ENABLED') === 'true' && !!openAIKey();
}
