# API NatCash en Haïti : accepter des paiements avec Kobara

Kobara expose une API de paiement pour intégrer NatCash à votre site. Votre intégration reste côté Kobara : ce guide ne décrit pas l'API officielle de Natcom.

## Prérequis côté marchand

Activez NatCash sur un compte marchand Kobara vérifié et habilité au mode Live. Utilisez une clé secrète Live autorisée à créer des paiements et configurez un webhook Live. Gardez les deux secrets exclusivement côté serveur.

## Demander un checkout NatCash

Choisissez un montant entier en gourdes pour éviter une différence liée à l'arrondi sur le parcours NatCash Web.

```bash
curl https://api.kobara.app/v1/payments \
  -X POST \
  -H "Authorization: Bearer ${KOBARA_API_KEY}" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: order-2042-natcash-1" \
  -d '{"amount":500,"currency":"HTG","provider":"natcash","success_url":"https://example.com/orders/2042"}'
```

Sauvegardez `data.id` et le montant renvoyé avec votre commande NatCash, puis ouvrez `data.payment_url` sans attendre le webhook. Le client suit le parcours proposé par le lien retourné. Le nom et le téléphone du payeur ne sont pas requis dans cet exemple.

## Confirmer la réception, même si le client ferme la page

Une réponse HTTP 200 contient `data.id`, `data.status` et `data.payment_url`. Exemple de champs utiles (valeurs illustratives) :

```json
{"status":"success","data":{"id":"10000000-0000-4000-8000-000000000001","provider":"natcash","status":"pending"}}
```

Utilisez l'URL réellement retournée dans `data.payment_url`. Si le moyen est indisponible, suivez le code d'erreur et vérifiez l'état du paiement avant toute reprise. Consultez [les erreurs](/docs/errors).

Validez la commande uniquement après réception de `payment.succeeded` sur votre serveur. Vérifiez le montant, la devise et l'identifiant du paiement. Pour authentifier la notification, extrayez le timestamp `t` et la signature `v1` de `Kobara-Signature`. Refusez les timestamps hors fenêtre, recalculez le HMAC-SHA256 sur `t + "." + corps HTTP brut` avec le secret de l'endpoint, et comparez le résultat hexadécimal en temps constant avant de lire le JSON. Dédupliquez les confirmations par environnement, type d'événement et identifiant du paiement (`data.id`).

Après une coupure réseau, réutilisez la même clé d'idempotence avec le même JSON. Le serveur peut rejouer la réponse initiale, ou répondre `409` si l'opération n'est pas terminée ou si la requête ne correspond pas. N'envoyez pas une nouvelle clé pour contourner un état incertain.

Voir [le contrat des webhooks](/docs/webhooks) et [l'aide NatCash pour les marchands](https://help.kobara.app/natcash/accept-payments).
