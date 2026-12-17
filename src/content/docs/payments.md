# API Paiements Kobara (MonCash, NatCash, Carte, PayPal et Crypto)

L'objet **Payment** représente une transaction de paiement initiée via Kobara.

Kobara sert de couche d'intégration unifiée pour **MonCash**, **NatCash**, **Carte Bancaire**, **Apple Pay**, **Google Pay**, **PayPal** et les **cryptomonnaies**. Une seule API permet de créer un paiement, choisir le moyen, suivre le statut et recevoir les confirmations webhook.

Cette API permet de :

* créer une session de paiement (MonCash, NatCash, Carte/PayPal, Crypto ou Kobara Checkout) ;
* générer une URL checkout sécurisée ;
* suivre le statut d'un paiement en temps réel ;
* recevoir les confirmations webhook signées HMAC ;
* synchroniser les transactions et soldes avec votre dashboard Kobara.

Toutes les transactions créées via cette API sont enregistrées dans la table `payments` avec référence unique, montants bruts, frais et montants nets.

---

## Widget de paiement

Créez le paiement depuis votre serveur avec `provider: "carte"` et une clé d’idempotence par commande. Retournez au navigateur uniquement `data.id`, `data.checkout_url`, `data.available_methods`, `data.amount`, `data.currency` et `data.estimated_amount_usd`. N’envoyez aucune clé secrète au navigateur.

```html
<div id="kobara-methodes"></div>
<script src="https://kobara.app/kobara-checkout.js"></script>
<script>
  // Appelez cette fonction avec les données reçues de votre serveur.
  function afficherPaiement(data) {
    window.KobaraCheckout.mount("#kobara-methodes", data);
  }
</script>
```

Le widget indique une estimation en USD pour les commandes en HTG. Le client confirme le montant final dans le formulaire de paiement. Les logos Visa, Mastercard et American Express ouvrent le formulaire carte sur le checkout Kobara. Apple Pay, Google Pay et PayPal sont des choix distincts. Chaque lien reprend la même référence et présélectionne la méthode. Le portefeuille doit être compatible avec le navigateur et configuré sur l’appareil. Une authentification bancaire ou PayPal peut ouvrir une interface externe.

Le widget ne collecte pas les numéros de carte. Pour une commande déjà créée, réutilisez la session tant qu’elle reste valide. Attendez le [webhook signé](https://docs.kobara.app/docs/webhooks) avant de livrer la commande.

## Endpoint

```http
POST /v1/payments
```

Base URL :
```txt
https://api.kobara.app
```

Exemple :
```http
POST https://api.kobara.app/v1/payments
```

---

## Authentification

Cette route nécessite une **Secret API Key** Kobara.

```http
Authorization: Bearer kbr_sk_live_VOTRE_CLE_API
```

⚠️ Les clés secrètes doivent toujours rester côté serveur.

---

## Idempotency Key

Pour éviter les doubles paiements causés par des retries ou pertes de connexion, envoyez systématiquement un header `Idempotency-Key` :

```http
Idempotency-Key: 8f3d4e2a-93c2-4c0f-bbe0-95ab31f6d712
```

---

## Créer un paiement

### Requête JSON

```json
{
  "amount": 2500,
  "currency": "HTG",
  "provider": "kobara",
  "description": "Abonnement Premium (1 mois)",
  "customer": {
    "name": "Jean Exemple",
    "email": "jean@example.com",
    "phone": "50934567890"
  },
  "metadata": {
    "internal_order_id": "ORD-89457",
    "plan_tier": "premium"
  },
  "success_url": "https://monsite.com/success",
  "cancel_url": "https://monsite.com/cancel"
}
```

---

## Champs de la requête

### `amount` *(number, requis)*
Montant du paiement (ex: `2500`).

### `currency` *(string, optionnel)*
Devise utilisée (`"HTG"` par défaut).

### `provider` *(string, optionnel)*
Spécifie l'expérience de paiement que vous souhaitez offrir à votre client :

* `"kobara"` **(Défaut, Recommandé)** : Redirige vers la page de *Kobara Checkout* unifié. Le client choisit librement parmi tous les moyens de paiement activés (MonCash, NatCash, Carte/PayPal).
* `"card"` *(alias historique : `"carte"`)* : présélectionne les champs sécurisés de carte de débit ou crédit sur le checkout Kobara.
* `"paypal"` : présélectionne la connexion au compte PayPal.
* `"apple_pay"` : présélectionne Apple Pay lorsque le navigateur et l’appareil sont éligibles.
* `"google_pay"` : présélectionne Google Pay lorsque le navigateur et l’appareil sont éligibles.
* `"moncash"` : Redirige **directement** vers la page de paiement MonCash.
* `"natcash"` : Redirige **directement** vers le paiement NatCash.
* `"crypto"` : ouvre le checkout crypto Kobara. Le client choisit une crypto et un réseau autorisés, puis Kobara affiche le montant exact, l’adresse et le QR code. Le solde marchand est crédité en USD après confirmation finale.

Les paiements internationaux sont convertis en USD selon le taux configuré par Kobara au moment où l’ordre est créé. Si la méthode demandée n’est pas disponible sur l’appareil, le checkout propose automatiquement une méthode compatible. Les données de carte ne transitent jamais par votre serveur ni par l’API de votre marchand.

Après confirmation, la transaction est enregistrée dans la devise du compte réellement crédité. Par exemple, un lien créé en HTG mais réglé par carte, PayPal ou crypto est enregistré en USD; un règlement MonCash ou NatCash reste enregistré en HTG. Les champs `amount`, `fee_amount`, `net_amount` et `currency` du paiement confirmé suivent cette devise de règlement. Le devis initial reste disponible dans `metadata.original_quote` pour l’audit.

### `crypto_currency` *(string, optionnel)*
Utilisé uniquement avec `provider: "crypto"`. Valeurs autorisées : `btc`, `eth`, `trx`, `ton`, `bnbbsc`, `usdttrc20`, `usdterc20`, `usdc`, `usdtbsc`, `pyusd` et `usdcbsc`. Si ce champ est omis, le client choisit sur le checkout Kobara.

Le montant USD de référence est figé lors de la création. Les frais Kobara sont de 3 % et le montant net est crédité sur le solde USD uniquement après confirmation du paiement.

Le checkout affiche uniquement les cryptomonnaies compatibles avec le montant demandé. Lorsqu’un minimum réseau est supérieur au montant du paiement, l’option concernée est désactivée et son minimum est affiché. Consultez la section [Erreurs API](/docs/errors) pour les codes utiles à votre intégration.

### `white_label` *(object, optionnel)*
Personnalise uniquement le checkout crypto créé par l’API. Les champs acceptés sont `label` (80 caractères maximum), `logo_url` (HTTPS obligatoire) et `accent_color` au format hexadécimal `#RRGGBB`. Aucun HTML ou CSS arbitraire n’est accepté.

```json
{
  "white_label": {
    "label": "Acme Store",
    "logo_url": "https://cdn.example.com/acme-logo.png",
    "accent_color": "#F95005"
  }
}
```

### `description` *(string, optionnel)*
Description visible dans le dashboard et sur la page de paiement.

### `customer` *(object, optionnel)*
Informations du client (`name`, `email`, `phone`).

### `metadata` *(object, optionnel)*
Objet JSON libre permettant de stocker vos identifiants internes et références de commande.

### `success_url` *(string, optionnel)*
URL de redirection vers votre site après paiement réussi.

### `cancel_url` *(string, optionnel)*
URL de redirection vers votre site si le client annule le paiement.

---

## Réponse API

### Réponse 200 OK

```json
{
  "status": "success",
  "data": {
    "id": "4dd6a06c-cf68-42cf-91b5-2f3e92f5b861",
    "reference": "KOB1786816177430123456",
    "amount": 2500,
    "net_amount": 2427.5,
    "fee_amount": 72.5,
    "status": "pending",
    "environment": "live",
    "paid_at": null,
    "checkout_url": "https://pay.kobara.app/checkout/4dd6a06c-cf68-42cf-91b5-2f3e92f5b861",
    "url": "https://pay.kobara.app/checkout/4dd6a06c-cf68-42cf-91b5-2f3e92f5b861",
    "payment_url": "https://pay.kobara.app/checkout/4dd6a06c-cf68-42cf-91b5-2f3e92f5b861",
    "paymentUrl": "https://pay.kobara.app/checkout/4dd6a06c-cf68-42cf-91b5-2f3e92f5b861"
  }
}
```

---

## Exemple Node.js

```js
const response = await fetch("https://api.kobara.app/v1/payments", {
  method: "POST",
  headers: {
    "Authorization": "Bearer kbr_sk_live_VOTRE_CLE_API",
    "Content-Type": "application/json",
    "Idempotency-Key": "unique-order-uuid-12345"
  },
  body: JSON.stringify({
    amount: 2500,
    currency: "HTG",
    provider: "card", // Présélectionne la carte sur le checkout hébergé
    description: "Abonnement Premium",
    customer: {
      name: "Jean Exemple",
      email: "jean@example.com",
      phone: "50934567890"
    },
    success_url: "https://monsite.com/success",
    cancel_url: "https://monsite.com/cancel"
  })
});

const data = await response.json();
console.log("URL de redirection paiement :", data.data.checkout_url);
```

### Exemple crypto

```bash
curl https://api.kobara.app/v1/payments \
  -X POST \
  -H "Authorization: Bearer kbr_sk_live_VOTRE_CLE_API" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: crypto-order-8844" \
  -d '{
    "amount": 25,
    "currency": "USD",
    "provider": "crypto",
    "description": "Commande ORDER-8844",
    "success_url": "https://monsite.com/success",
    "cancel_url": "https://monsite.com/cancel"
  }'
```

---

## Exemple cURL

```bash
curl https://api.kobara.app/v1/payments \
  -X POST \
  -H "Authorization: Bearer kbr_sk_live_VOTRE_CLE_API" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: 8f3d4e2a-93c2-4c0f-bbe0-95ab31f6d712" \
  -d '{
    "amount": 2500,
    "currency": "HTG",
    "provider": "kobara",
    "description": "Abonnement Premium",
    "customer": {
      "name": "Jean Exemple",
      "email": "jean@example.com",
      "phone": "50934567890"
    },
    "success_url": "https://monsite.com/success",
    "cancel_url": "https://monsite.com/cancel"
  }'
```
