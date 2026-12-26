# Checkout hébergé unifié

Depuis votre serveur, créez le paiement avec `provider: "kobara"`. Enregistrez `data.id` avec la commande, puis dirigez le navigateur vers **`data.checkout_url`**, sans reconstruire l’URL. Les alias `data.payment_url`, `data.url` et `data.paymentUrl` contiennent la même valeur. La création retourne HTTP 200 : elle ne confirme pas un encaissement.

```bash
curl --fail-with-body https://api.kobara.app/v1/payments \
  -H "Authorization: Bearer ${KOBARA_API_KEY}" \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: order-1042-attempt-1' \
  --data '{"amount":1300,"currency":"HTG","provider":"kobara","metadata":{"order_id":"1042"}}'
```

Le checkout affiche les catégories autorisées et disponibles : Carte bancaire, PayPal, MonCash et NatCash. Apple Pay et Google Pay apparaissent dans la modale Carte bancaire, et non comme catégories séparées. Consultez [Disponibilité](/docs/payment-availability) avant de filtrer les méthodes.

PayPal, MonCash et NatCash utilisent leur parcours de redirection respectif. PayPal ouvre l'approbation officielle du fournisseur après Continuer ; seule la carte ouvre la modale sécurisée Kobara. Pour une redirection PayPal directe depuis l'API, consultez [PayPal](/docs/paypal).

Les URL HTTPS facultatives `success_url` et `cancel_url` sont des destinations de navigation : enregistrez leurs origines si votre configuration l’exige, notamment si vous envoyez `payment_methods`. Une fermeture, un abandon ou un retour navigateur ne prouve pas un échec ni un succès. Votre serveur doit utiliser [la lecture du paiement et les webhooks signés](/docs/webhooks) avant de livrer. Si le paiement reste en attente, ne créez pas une nouvelle tentative sans vérifier la précédente.

Pour une modale sur votre propre site, utilisez le [widget carte](/docs/direct-card).

## Exemples serveur : PHP et Python

Ces exemples renvoient les données Kobara à votre code serveur. Dans une intégration réelle, remplacez le corps par les valeurs de votre commande authentifiée et conservez sa clé d’idempotence entre les essais.

```php
<?php
$request = curl_init('https://api.kobara.app/v1/payments');
curl_setopt_array($request, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 15,
    CURLOPT_HTTPHEADER => [
        'Authorization: Bearer ' . getenv('KOBARA_API_KEY'),
        'Content-Type: application/json',
        'Idempotency-Key: order-1042-attempt-1'
    ],
    CURLOPT_POSTFIELDS => json_encode([
        'provider' => 'kobara', 'amount' => 1300, 'currency' => 'HTG'
    ], JSON_THROW_ON_ERROR)
]);
$body = curl_exec($request);
if ($body === false || curl_getinfo($request, CURLINFO_HTTP_CODE) !== 200) {
    throw new RuntimeException('Création Kobara non confirmée');
}
$payment = json_decode($body, true, 512, JSON_THROW_ON_ERROR)['data'];
// Persister $payment['id'] puis ouvrir $payment['checkout_url'].
```

```python
import json
import os
from urllib.request import Request, urlopen

request = Request(
    "https://api.kobara.app/v1/payments",
    data=json.dumps({"provider": "kobara", "amount": 1300, "currency": "HTG"}).encode(),
    headers={
        "Authorization": "Bearer " + os.environ["KOBARA_API_KEY"],
        "Content-Type": "application/json",
        "Idempotency-Key": "order-1042-attempt-1",
    },
    method="POST",
)
with urlopen(request, timeout=15) as response:
    payment = json.load(response)["data"]
# Persister payment["id"] puis ouvrir payment["checkout_url"].
```

Pour Node.js, le [guide carte](/docs/direct-card) montre le même POST avec `fetch` : utilisez `provider: "kobara"` et ouvrez l’URL sans créer de session navigateur.
