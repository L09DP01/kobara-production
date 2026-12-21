# Métadonnées de paiement

Lors de la création d’un paiement, utilisez l’objet `metadata` pour conserver une référence de rapprochement non sensible.

```json
{"amount":1300,"currency":"HTG","provider":"kobara","metadata":{"order_id":"ORD-8844"}}
```

Enregistrez aussi l’identifiant de paiement retourné dans votre base. Ne placez pas de secrets, de données de carte ni de jetons dans les métadonnées. La lecture unitaire retourne les métadonnées avec le paiement ; elle n’implémente pas le paramètre `expand[]`. Ne supposez pas que d’autres ressources exposent les mêmes champs.
