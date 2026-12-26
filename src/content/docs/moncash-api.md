# API MonCash en Haïti : accepter des paiements avec Kobara

Kobara est une passerelle qui permet à votre site d'encaisser avec MonCash. Vous appelez l'API Kobara, pas l'API officielle de Digicel.

## Préparer votre intégration

- Utilisez un compte marchand Kobara vérifié, habilité au mode Live et aux paiements MonCash.
- Conservez une clé secrète Live avec la permission `payments:create` sur votre serveur.
- Associez chaque commande à sa tentative de paiement et configurez un endpoint webhook Live avec son secret de signature.

## Créer un paiement MonCash en HTG

```bash
curl https://api.kobara.app/v1/payments \
  -X POST \
  -H "Authorization: Bearer ${KOBARA_API_KEY}" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: order-1042-moncash-1" \
  -d '{"amount":750,"currency":"HTG","provider":"moncash","success_url":"https://example.com/orders/1042"}'
```

Enregistrez `data.id` sur la commande et ouvrez `data.payment_url` dans le navigateur du client. Selon la configuration du marchand, le lien mène au parcours MonCash ou au checkout Kobara. N'attendez pas la confirmation avant d'ouvrir le lien : le client doit d'abord pouvoir payer ou autoriser la demande. La `success_url` est un retour de navigation, pas une preuve de paiement.

## Valider la commande côté serveur

Une réponse HTTP 200 contient `data.id`, `data.status` et `data.payment_url`. Exemple de champs utiles (valeurs illustratives) :

```json
{"status":"success","data":{"id":"10000000-0000-4000-8000-000000000001","provider":"moncash","status":"pending"}}
```

Utilisez l'URL réellement retournée dans `data.payment_url`. HTTP 403 avec `code: "PAYMENT_METHOD_NOT_ENABLED"` signifie que ce moyen n'est pas autorisé pour la demande. Consultez [les erreurs](/docs/errors).

Attendez l'événement `payment.succeeded` et rapprochez le paiement de la commande en vérifiant son identifiant, son montant et sa devise. Lisez `t` et `v1` dans `Kobara-Signature`, vérifiez la fraîcheur de `t` puis calculez le HMAC-SHA256 de `t + "." + corps HTTP brut` avec le secret du webhook. Comparez la signature hexadécimale en temps constant avant de parser le JSON, puis dédupliquez les livraisons par environnement, type d'événement et identifiant du paiement (`data.id`).

Si la réponse de création est perdue, renvoyez le même JSON avec la même `Idempotency-Key` pour cette tentative. Kobara rejoue une réponse enregistrée ; une requête encore en cours ou des données modifiées sous la même clé peuvent renvoyer `409`. Ne créez pas une autre tentative tant que l'état de la première est incertain.

Voir [la vérification de signature](/docs/webhooks) et [l'aide MonCash pour les marchands](https://help.kobara.app/moncash/accept-payments).
