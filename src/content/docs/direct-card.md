# Paiement carte intégré avec le widget

Pour ouvrir la modale officielle dans votre propre checkout, utilisez le [SDK navigateur](/docs/payment-sdk). Le fournisseur API `card` renvoie aussi une URL hébergée : la création seule n’ouvre pas la modale. Le SDK est requis pour l’ouverture intégrée, pas pour suivre l’URL retournée.

Créez le paiement et la session depuis le serveur du marchand. Cet exemple Node.js utilise une commande déjà authentifiée et chargée côté serveur ; le prix ne doit pas venir du navigateur.

```js
export async function createCardSession(order) {
  const origin = new URL(process.env.STORE_URL).origin;
  const headers = {
    Authorization: 'Bearer ' + process.env.KOBARA_API_KEY,
    'Content-Type': 'application/json'
  };
  async function post(path, body, extra = {}) {
    const response = await fetch('https://api.kobara.app' + path, {
      method: 'POST', headers: { ...headers, ...extra },
      body: JSON.stringify(body)
    });
    const result = await response.json();
    if (!response.ok) throw new Error('Kobara HTTP ' + response.status);
    return result.data;
  }
  const payment = await post('/v1/payments', {
    amount: order.amount, currency: order.currency, provider: 'card',
    metadata: { order_id: String(order.id) }
  }, { 'Idempotency-Key': order.attemptKey });
  const payment_methods = payment.available_methods.filter(
    method => ['card', 'apple_pay', 'google_pay'].includes(method));
  if (!payment_methods.length) throw new Error('Aucune option carte autorisée');
  return post('/v1/checkout/sessions', {
    payment_id: payment.id, origin,
    order_reference: String(order.id), payment_methods
  });
}
```

Conservez l’identifiant retourné avec la commande et transmettez uniquement la session à son navigateur. Chargez `https://kobara.app/v1/kobara.js`, initialisez avec `sessionId` et `clientToken`, puis appelez `widget.mount({ container: "#kobara-payment-widget" })`. Le [guide SDK](/docs/payment-sdk) contient le HTML, les callbacks et le démontage. Vous pouvez aussi [utiliser votre propre bouton](/docs/custom-payment-button).

Les champs de débit/crédit restent dans la modale Kobara, non personnalisable, sans rechargement à l’ouverture. Une authentification bancaire peut demander une étape supplémentaire. Fermer la modale ne permet ni d’annuler une transaction déjà autorisée ni de la considérer payée. N’intégrez pas Stripe directement et ne transmettez jamais votre clé API secrète au navigateur.
