# SDK PHP

Le SDK PHP officiel crée des paiements Kobara, demande des retraits MonCash ou NatCash et vérifie les webhooks. La Secret API Key Live doit rester sur votre serveur.

## Installation

```bash
composer require kobara/php-sdk
```

## Initialisation

```php
use Kobara\KobaraClient;

$kobara = new KobaraClient($_ENV['KOBARA_SECRET_KEY']);
```

L'URL Production utilisée par défaut est `https://api.kobara.app/v1`.

## Créer un paiement

```php
$payment = $kobara->payments->create([
    'amount' => 2500,
    'currency' => 'HTG',
    'provider' => 'kobara',
    'description' => 'Commande ORDER-001',
    'customer' => [
        'name' => 'Jean Pierre',
        'email' => 'jean@example.com',
        'phone' => '50937000000',
    ],
    'success_url' => 'https://boutique.example/success',
    'cancel_url' => 'https://boutique.example/cancel',
    'metadata' => ['order_id' => 'ORDER-001'],
], 'payment-ORDER-001');

echo $payment['data']['checkout_url'];
```

Le second argument est l'`Idempotency-Key`. Si vous l'omettez, le SDK en génère une. Réutilisez votre clé uniquement pour relancer le même payload.

### Fournisseurs de paiement

`provider` accepte `kobara`, `moncash`, `moncash_web`, `moncash_ussd`, `natcash`, `natcash_web`, `natcash_ussd`, `card`, `carte`, `paypal`, `apple_pay` et `google_pay`.

`kobara` laisse le client choisir sur le checkout unifié. `moncash`, `natcash` et `paypal` utilisent l'URL de redirection retournée. Pour `card` ou `carte`, créez une session et ouvrez la [modale carte Kobara via le SDK navigateur](/docs/direct-card). Carte, PayPal, Apple Pay et Google Pay exigent l'activation du compte USD. Ne transmettez pas de données de carte dans le payload SDK.

## Vérifier un paiement et créer une session

Pour vérifier un paiement et ouvrir une modale carte, utilisez les [routes publiques documentées](/docs/direct-card). Les méthodes `payments->get($paymentId)` et `payments->createSession($payload)` sont disponibles dans la branche source mise à jour du [SDK PHP](https://github.com/L09DP01/kobara-php-sdk). Vérifiez que votre version installée les expose ; sinon utilisez l'API REST.

```php
try {
    $result = $kobara->payments->get($payment['data']['id']);
    echo $result['data']['status']; // Exemple : pending
} catch (\Kobara\Exceptions\KobaraAPIException $error) {
    error_log((string) $error->getStatusCode());
    // Vérifier le paiement avant de relancer une opération.
}
```

La version source mise à jour expose aussi getApiCode() et getPaymentId(). Consultez [Erreurs](/docs/errors).

## Créer un retrait

```php
$withdrawal = $kobara->withdrawals->create([
    'amount' => 1000,
    'method' => 'natcash',
    'account_currency' => 'HTG',
    'wallet' => '50941234567',
    'description' => 'Retrait principal boutique',
], 'withdrawal-ORDER-001');

echo $withdrawal['data']['status'];
```

L'API publique accepte uniquement `moncash` et `natcash`. Le compte débité peut être `HTG` ou `USD`; le montant envoyé au portefeuille est en HTG. Les frais sont de 5 %. Un encaissement local devient disponible au premier des deux moments suivants: 12 heures après sa confirmation ou au prochain passage à 08:00 (le même matin si confirmé avant 08:00) en heure d'Haïti.

## Vérifier un webhook

```php
$event = $kobara->webhooks->constructEvent(
    $rawBody,
    $_SERVER['HTTP_KOBARA_SIGNATURE'],
    $_ENV['KOBARA_WEBHOOK_SECRET'],
);
```

Le helper vérifie la chaîne signée `timestamp + "." + rawBody` ainsi qu'une fenêtre anti-rejeu de cinq minutes. Ne reconstruisez pas le JSON avant la vérification.

## Surface publique actuelle

Cette version correspond aux deux routes Production publiées: `POST /v1/payments` et `POST /v1/withdrawals`. Les autres opérations restent disponibles depuis le dashboard, pas depuis l'API publique v1.
