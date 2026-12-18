import { readCheckoutSession, sessionResponse } from '@/lib/server/checkout-sessions';

export async function GET(request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const session = await readCheckoutSession(request, (await params).sessionId);
    return sessionResponse(request, session ? { data: session } : { error: 'SESSION_UNAVAILABLE' }, session ? 200 : 404);
  } catch {
    return sessionResponse(request, { error: 'CHECKOUT_UNAVAILABLE' }, 503);
  }
}
export async function OPTIONS(request: Request) { return sessionResponse(request, {}); }
