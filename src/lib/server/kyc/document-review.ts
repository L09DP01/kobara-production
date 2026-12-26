import 'server-only';
import { z } from 'zod';
import { documentReviewEnabled, generateText, openAIModel } from '../openai';

const schema = z.object({
  risk_level: z.enum(['low', 'medium', 'high', 'critical']),
  observations: z.array(z.string()),
  admin_summary: z.string(),
});

export async function reviewKycDocuments(documents: Blob[]) {
  if (!documentReviewEnabled() || !documents.length) return null;
  const images = await Promise.all(documents.map(async document => {
    const mimeType = document.type || 'image/jpeg';
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType) || document.size > 10 * 1024 * 1024) {
      throw new Error('KYC_DOCUMENT_FORMAT');
    }
    return { type: 'image' as const, image: new Uint8Array(await document.arrayBuffer()), mimeType };
  }));
  const { text } = await generateText({
    model: openAIModel('KYC_DOCUMENT_AI_MODEL'), json: true,
    system: 'Analyse uniquement la lisibilité et la qualité visuelle des documents pour aider un examinateur humain. Ne compare pas de visages, ne déduis pas une identité, une preuve de vie ou une authenticité, et ne décide pas du KYC. Ne reproduis pas de données personnelles. Retourne un objet JSON avec risk_level (low, medium, high, critical), observations (tableau de textes) et admin_summary (texte).',
    messages: [{ role: 'user', content: [{ type: 'text', text: 'Évalue la qualité documentaire.' }, ...images] }],
  });
  return { ...schema.parse(JSON.parse(text)), recommended_status: 'in_review' as const, provider: 'openai' };
}
