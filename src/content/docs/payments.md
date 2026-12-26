# API Paiements Kobara (MonCash, NatCash, Carte, PayPal)

L'objet **Payment** représente une transaction de paiement initiée via Kobara.

Kobara sert de couche d'intégration unifiée pour **MonCash**, **NatCash**, **Carte Bancaire**, **Apple Pay**, **Google Pay**, **PayPal**. Une seule API permet de créer un paiement, choisir le moyen, suivre le statut et recevoir les confirmations webhook.

Cette API permet de :

* créer une session de paiement (MonCash, NatCash, Carte/PayPal ou Kobara Checkout) ;
* générer une URL checkout sécurisée ;
* suivre le statut d'un paiement en temps réel ;
* recevoir les confirmations webhook signées HMAC ;
* synchroniser les transactions et soldes avec votre dashboard Kobara.

Chaque paiement possède un identifiant et une référence permettant de consulter son statut, son montant et ses frais dans Kobara.

---

## Choisir le parcours

| `provider` | Parcours du client |
| --- | --- |
| `moncash` | [MonCash](/docs/moncash-api) : redirection vers `data.checkout_url`. |
| `natcash` | [NatCash](/docs/natcash-api) : redirection vers `data.checkout_url`. |
| `paypal` | [PayPal](/docs/paypal) : redirection vers la page d'approbation PayPal retournée. |
| `card` ou `carte` | [Carte](/docs/direct-card) : ouverture de la modale Kobara sur votre site grâce au SDK. |
| `kobara` | [Checkout hébergé unifié](/docs/hosted-checkout) : redirection vers `data.checkout_url` pour choisir un moyen disponible. |
- [Disponibilité des méthodes](/docs/payment-availability) et [contrat OpenAPI](https://docs.kobara.app/openapi.json).

## Widget historique de redirection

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

Ce script historique redirige vers le checkout Kobara ; il ne monte pas la modale sur le site du marchand. Apple Pay et Google Pay sont regroupés sous Carte bancaire et détectés dans le checkout. Le client confirme le montant final dans le formulaire de paiement.

Le widget ne collecte pas les numéros de carte. Pour une commande déjà créée, réutilisez la session tant qu’elle reste valide. Attendez le [webhook signé](https://docs.kobara.app/docs/webhooks) avant de livrer la commande.

## Intégrer un paiement par carte

Activez **Carte bancaire** dans les moyens de paiement du dashboard et terminez la configuration du compte USD si elle est requise. Vérifiez que la clé API et les moyens activés correspondent à l'environnement test ou live. Configurez un endpoint webhook et conservez son secret côté serveur.

Pour un paiement carte intégré, créez le paiement depuis votre serveur avec `provider: "card"`, puis créez une session et ouvrez la modale Kobara avec le SDK. Le client reste sur votre site. Suivez le [guide complet de paiement carte](/docs/direct-card) et le [bouton personnalisé](/docs/custom-payment-button). Une intégration qui préfère le checkout hébergé peut utiliser `data.checkout_url` à la place.

```js
// Côté serveur. order.id doit identifier une seule tentative de paiement.
async function createCardPayment(order) {
  const response = await fetch("https://api.kobara.app/v1/payments", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.KOBARA_SECRET_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `card-${order.id}`
    },
    body: JSON.stringify({
      amount: order.amount,
      currency: "HTG",
      provider: "card",
      description: "Commande " + order.id,
      metadata: { internal_order_id: order.id },
      success_url: "https://monsite.com/success",
      cancel_url: "https://monsite.com/cancel"
    })
  });
  const result = await response.json();
  if (!response.ok || !result.data?.checkout_url) {
    throw new Error("Création du paiement impossible");
  }
  // Enregistrer result.data.id avec la commande avant de créer la session SDK.
  return { paymentId: result.data.id, checkoutUrl: result.data.checkout_url };
}
```

Pour la modale, utilisez `paymentId` dans la création de session décrite dans le [guide SDK](/docs/payment-sdk), puis appelez `kobara.payments.start({ method: 'card' })`. Configurez les domaines de retour autorisés pour votre marchand. En cas de coupure, réessayez avec la même clé et le même corps pour la même tentative. Ne créez pas une nouvelle tentative tant que le résultat de la précédente est inconnu. Apple Pay et Google Pay sont proposés dans la modale lorsque disponibles.

Ne validez pas une commande sur la seule redirection vers `success_url`. Configurez le webhook de l'environnement concerné, vérifiez `Kobara-Signature` sur le corps HTTP brut avec le secret de cet endpoint et contrôlez le timestamp. Pour `payment.succeeded`, vérifiez la référence, l'environnement, le montant et la devise attendus, puis marquez la commande payée une seule fois. Le montant de règlement peut être en USD : comparez-le au devis enregistré. Voir [la vérification HMAC et l'exemple serveur](https://docs.kobara.app/docs/webhooks).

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

* `"kobara"` **(Défaut, Recommandé)** : redirige vers le checkout hébergé Kobara. Le client choisit parmi les moyens activés et disponibles.
* `"card"` *(alias : `"carte"`)* : pour un paiement intégré à votre site, créez le paiement puis une session et ouvrez la [modale sécurisée Kobara avec le SDK](/docs/direct-card), sans redirection ni rechargement de votre page. L'API retourne également une URL hébergée pour les intégrations qui choisissent ce parcours.
* `"paypal"` : initialise un ordre PayPal et retourne directement son URL d'approbation officielle dans `data.checkout_url` ; voir [PayPal](/docs/paypal).
* `"apple_pay"` : présélectionne Apple Pay lorsque le navigateur et l’appareil sont éligibles.
* `"google_pay"` : présélectionne Google Pay lorsque le navigateur et l’appareil sont éligibles.
* `"moncash"` : redirige vers le parcours de paiement MonCash retourné dans `data.checkout_url`.
* `"natcash"` : redirige vers le parcours de paiement NatCash retourné dans `data.checkout_url`.

Pour MonCash, NatCash, PayPal et le checkout unifié, utilisez l'URL retournée par Kobara telle quelle. Pour une carte intégrée à votre propre site, ouvrez la session avec le SDK à la place de la redirection. Dans tous les cas, conservez `data.id` et confirmez le règlement côté serveur avant de livrer la commande.

Dans **Paramètres > Moyens de paiement > Taux de conversion HTG / USD**, un propriétaire autorisé au compte USD peut choisir le taux Kobara ou définir son propre taux (1 à 1 000 HTG pour 1 USD, quatre décimales maximum). Lors de la création d'une commande API ou d'une tentative sur un lien, Kobara verrouille le taux côté serveur. Aucun paramètre de requête ou métadonnée marchande ne peut le remplacer. Carte, Apple Pay, Google Pay et PayPal utilisent ce taux pour une commande HTG. Une commande déjà en USD n'est pas convertie ; MonCash, NatCash et les retraits ne changent pas.

Pour une commande de 1 500 HTG au taux de 150 HTG/USD, le montant traité est de 10 USD avant frais. Pour une création avec un moyen international disponible, `data.estimated_amount_usd` et, lorsqu'une conversion a été verrouillée, `data.exchange_rate` décrivent ce montant et son taux. Un checkout unifié peut cependant se terminer par un paiement local en HTG. Les paiements antérieurs à cette fonctionnalité ne sont pas recalculés rétroactivement et peuvent ne pas avoir d'instantané de taux.

Après confirmation, la transaction est enregistrée dans la devise du compte réellement crédité. Par exemple, un lien créé en HTG mais réglé par carte ou PayPal est enregistré en USD; un règlement MonCash ou NatCash reste enregistré en HTG. Les champs `amount`, `fee_amount`, `net_amount` et `currency` du paiement confirmé suivent cette devise de règlement. Le devis initial reste disponible dans `metadata.original_quote` pour l’audit.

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
