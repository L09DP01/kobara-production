import { readCheckoutSession, sessionResponse } from '@/lib/server/checkout-sessions';

export async function GET(request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const session = await readCheckoutSession(request, (await params).sessionId);
    if (!session) return sessionResponse(request, { error: 'SESSION_UNAVAILABLE' }, 404);
    const active = session.status === 'pending';
    return sessionResponse(request, { data: active ? session.payment_methods : [] });
  } catch {
    return sessionResponse(request, { error: 'CHECKOUT_UNAVAILABLE' }, 503);
  }
}
export async function OPTIONS(request: Request) { return sessionResponse(request, {}); }
