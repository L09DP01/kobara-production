# SDK JavaScript / TypeScript

Le package `kobara-js` fournit un client TypeScript léger pour créer des paiements et des retraits Kobara. Malgré son nom, il doit être exécuté côté serveur: il utilise une Secret API Key Live qui ne doit jamais être intégrée à un bundle navigateur ou mobile.

## Installation

Version disponible sur npm : **2.0.0**. Consultez les [versions npm](https://www.npmjs.com/package/kobara-js?activeTab=versions).

```bash
npm install kobara-js@2.0.0
```

## Initialisation

```ts
import { KobaraClient } from "kobara-js";

const kobara = new KobaraClient({
  apiKey: process.env.KOBARA_SECRET_KEY!,
});
```

L'URL par défaut est `https://api.kobara.app/v1`.

## Créer un paiement

```ts
const payment = await kobara.payments.create({
  amount: 1500,
  currency: "HTG",
  provider: "kobara",
  description: "Commande ORDER-001",
  customer: {
    name: "Jean Dupont",
    email: "jean@example.com",
    phone: "50937000000",
  },
  success_url: "https://boutique.example/success",
  cancel_url: "https://boutique.example/cancel",
}, {
  idempotencyKey: "payment-ORDER-001",
});

console.log(payment.data.checkout_url);
```

Le SDK génère une clé d'idempotence si elle n'est pas fournie. Une clé explicite et stable est recommandée pour les nouvelles tentatives réseau.

### Fournisseurs

Les valeurs acceptées sont `kobara`, `moncash`, `moncash_web`, `moncash_ussd`, `natcash`, `natcash_web`, `natcash_ussd`, `card`, `carte`, `paypal`, `apple_pay` et `google_pay`.

`kobara` ouvre le checkout unifié. `moncash`, `natcash` et `paypal` utilisent l'URL de redirection retournée. Pour `card` ou `carte`, créez une session et ouvrez la [modale carte Kobara via le SDK navigateur](/docs/direct-card) sans recharger votre site. Les moyens internationaux dépendent de leur disponibilité et d'un compte USD actif.

## Vérifier un paiement et créer une session

Pour la lecture d'un paiement et l'ouverture de la modale avec la version 2.0.0, suivez les [exemples serveur REST et SDK navigateur](/docs/direct-card). Le code source de la version 2.1.0 ajoute `payments.get(paymentId)` et `payments.createSession(payload)` ; utilisez ces méthodes uniquement dans une version qui les expose. Consultez [le dépôt SDK](https://github.com/L09DP01/kobara-js).

```ts
const result = await kobara.payments.get(payment.data.id);
console.log(result.data.status); // Exemple : pending
```

Les versions contenant cette mise à jour exposent aussi `KobaraAPIError` avec `statusCode`, `code` et, le cas échéant, `paymentId`. En cas de HTTP 503, vérifiez cet identifiant avant toute reprise. Voir [Erreurs](/docs/errors).

## Créer un retrait

```ts
const withdrawal = await kobara.withdrawals.create({
  amount: 1000,
  method: "moncash",
  account_currency: "USD",
  wallet: "50934567890",
  description: "Retrait solde USD",
}, {
  idempotencyKey: "withdrawal-ORDER-001",
});

console.log(withdrawal.data.payout_amount);
```

Seuls les versements vers `moncash` et `natcash` sont exposés. Le compte source peut être HTG ou USD et le portefeuille reçoit des HTG après frais de 5 % et conversion éventuelle. Un encaissement local devient disponible au premier des deux moments suivants: 12 heures après sa confirmation ou au prochain passage à 08:00 (le même matin si confirmé avant 08:00) en heure d'Haïti.

## Surface publique actuelle

Le SDK correspond à `POST /v1/payments` et `POST /v1/withdrawals`. Les méthodes de liste, de consultation et de création de liens annoncées par d'anciennes versions de ce guide ne correspondent pas à des routes publiques v1 et ont été retirées.
