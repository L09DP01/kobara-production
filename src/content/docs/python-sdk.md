# SDK Python

Le SDK Python officiel crée des paiements Kobara, demande des retraits MonCash ou NatCash et vérifie les webhooks. Utilisez-le uniquement dans votre backend avec une Secret API Key Live.

## Installation

Version disponible sur PyPI : **2.0.0**. Consultez les [versions PyPI](https://pypi.org/project/kobara/#history).

```bash
pip install kobara==2.0.0
```

## Initialisation

```python
import os
from kobara import Kobara

client = Kobara(api_key=os.environ["KOBARA_SECRET_KEY"])
```

L'URL Production utilisée par défaut est `https://api.kobara.app/v1`.

## Créer un paiement

```python
payment = client.payments.create({
    "amount": 2500,
    "currency": "HTG",
    "provider": "kobara",
    "description": "Commande ORDER-001",
    "customer": {
        "name": "Jean Pierre",
        "email": "jean@example.com",
        "phone": "50937000000",
    },
    "success_url": "https://boutique.example/success",
    "cancel_url": "https://boutique.example/cancel",
    "metadata": {"order_id": "ORDER-001"},
}, idempotency_key="payment-ORDER-001")

print(payment["data"]["checkout_url"])
```

Sans `idempotency_key`, le SDK génère une UUID. Fournissez une clé stable pour pouvoir relancer exactement la même requête après une coupure réseau.

### Fournisseurs de paiement

`provider` accepte `kobara`, `moncash`, `moncash_web`, `moncash_ussd`, `natcash`, `natcash_web`, `natcash_ussd`, `card`, `carte`, `paypal`, `apple_pay` et `google_pay`.

`kobara` ouvre le checkout unifié. `moncash`, `natcash` et `paypal` utilisent l'URL de redirection retournée. Pour `card` ou `carte`, créez une session et ouvrez la [modale carte Kobara via le SDK navigateur](/docs/direct-card). Les moyens internationaux nécessitent un compte USD actif et le moyen disponible. Ne transmettez pas les données sensibles dans le payload SDK.

## Vérifier un paiement et créer une session

Pour vérifier un paiement et ouvrir une modale carte avec la version 2.0.0, utilisez les [routes publiques documentées](/docs/direct-card). Les méthodes `payments.get(payment_id)` et `payments.create_session(payload)` sont disponibles dans le [code source 2.1.0](https://github.com/L09DP01/Kobara-python/tree/v2.1.0). Vérifiez que votre version installée les expose ; sinon utilisez l'API REST.

```python
from kobara import KobaraAPIError

try:
    result = client.payments.get(payment["data"]["id"])
    print(result["data"]["status"])  # Exemple : pending
except KobaraAPIError as error:
    print(error.status_code, error.code)
    # Vérifier le paiement avant de relancer une opération.
```

Les champs code et payment_id sont disponibles dans la version source mise à jour. Consultez [Erreurs](/docs/errors).

## Créer un retrait

```python
withdrawal = client.withdrawals.create({
    "amount": 1000,
    "method": "moncash",
    "account_currency": "HTG",
    "wallet": "50934567890",
    "description": "Retrait principal boutique",
}, idempotency_key="withdrawal-ORDER-001")

print(withdrawal["data"]["status"])
print(withdrawal["data"]["payout_amount"])
```

Seuls `moncash` et `natcash` sont acceptés. Le compte source peut être `HTG` ou `USD`, mais le portefeuille reçoit des HTG. Les frais sont de 5 % du montant brut. Un encaissement local devient disponible au premier des deux moments suivants: 12 heures après sa confirmation ou au prochain passage à 08:00 (le même matin si confirmé avant 08:00) en heure d'Haïti.

## Vérifier un webhook

```python
event = client.webhooks.construct_event(
    raw_body,
    request.headers["Kobara-Signature"],
    os.environ["KOBARA_WEBHOOK_SECRET"],
)
```

Le helper vérifie `HMAC-SHA256(secret, timestamp + "." + rawBody)` et une tolérance anti-rejeu de cinq minutes. Utilisez le corps HTTP brut avant tout décodage JSON.

## Surface publique actuelle

Cette version correspond à `POST /v1/payments` et `POST /v1/withdrawals`. Les listes, consultations unitaires et liens de paiement ne sont pas exposés par l'API publique v1 actuelle; gérez-les dans le dashboard.
