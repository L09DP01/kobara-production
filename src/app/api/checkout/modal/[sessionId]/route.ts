import {createAdminClient} from '@/utils/supabase/admin';
import {checkoutOrigin} from '@/lib/checkout-session-security';

export async function GET(_request:Request,{params}:{params:Promise<{sessionId:string}>}){
  const {sessionId}=await params;
  if(!/^[a-f0-9-]{36}$/.test(sessionId))return new Response('Indisponible',{status:404});
  const {data:s}=await createAdminClient().from('kobara_checkout_sessions').select('origin,expires_at').eq('id',sessionId).maybeSingle();
  if(!s||!(Date.parse(s.expires_at)>Date.now()))return new Response('Session expirée',{status:410});
  const origin=checkoutOrigin(s.origin);
  return new Response(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Paiement sécurisé Kobara</title><link rel="stylesheet" href="/kobara-modal.css"></head><body><main><header><img src="/Icone.png" alt="Kobara" width="32" height="32"><strong>KOBARA</strong><button id="close" aria-label="Fermer">×</button></header><h1>Paiement sécurisé</h1><p id="order"></p><p id="amount"></p><p id="status" role="status">Connexion sécurisée…</p><div id="wallets"></div><p id="separator" hidden>Ou payer par carte</p><div id="fields"></div><button id="pay" hidden>Payer maintenant</button><p id="error" role="alert"></p><footer>Paiement sécurisé par Kobara</footer></main><script src="/kobara-payment-errors.js"></script><script src="/kobara-modal.js"></script><script src="https://js.stripe.com/v3/"></script></body></html>`,{
    headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer',
      'Content-Security-Policy':`default-src 'none'; script-src 'self' https://js.stripe.com; style-src 'self'; img-src 'self' https://*.stripe.com data:; connect-src 'self' https://*.stripe.com; frame-src https://*.stripe.com https://*.stripe.network; frame-ancestors ${origin}; base-uri 'none'; form-action 'none'; object-src 'none'; sandbox allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox`,
      'X-Robots-Tag':'noindex, nofollow',
      'Permissions-Policy':`payment=(self "https://js.stripe.com")`}
  });
}
