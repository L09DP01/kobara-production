import 'server-only';
import { createAdminClient } from '@/utils/supabase/admin';
import { isEmailDeliveryConfigured, sendEmail } from '@/lib/server/mail';
import { usdActivationEmail } from '@/lib/usd-activation-email';

type Notice = { merchant_id: string; email: string; business_name: string };

export async function processUsdActivationNotices(limit = 20) {
  const result = { claimed: 0, accepted: 0, review: 0 };
  if (!await isEmailDeliveryConfigured('transactional')) return { ...result, configured: false };
  const db = createAdminClient();
  for (let i = 0; i < limit; i++) {
    const { data, error } = await db.rpc('claim_usd_activation_notice').maybeSingle<Notice>();
    if (error) throw new Error('USD_ACTIVATION_QUEUE_UNAVAILABLE');
    if (!data) break;
    result.claimed++;
    let accepted = false;
    try {
      const delivery = await sendEmail({
        to: data.email, ...usdActivationEmail(data.business_name),
        replyTo: 'support@kobara.app', idempotencyKey: `usd-activation-${data.merchant_id}`,
        presentation: { type: 'message', purpose: 'classic', context: 'Kobara Payments · Compte USD' },
      });
      accepted = delivery.success;
    } catch {
      // Ambiguous provider outcomes must not be resent automatically.
    }
    const { error: saveError } = await db.from('usd_activation_notices')
      .update({ state: accepted ? 'accepted' : 'review', accepted_at: accepted ? new Date().toISOString() : null })
      .eq('merchant_id', data.merchant_id).eq('state', 'sending');
    if (saveError) throw new Error('USD_ACTIVATION_DELIVERY_UNCERTAIN');
    if (accepted) result.accepted++;
    else result.review++;
  }
  return { ...result, configured: true };
}
