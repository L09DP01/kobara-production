# PayPal

Pour présélectionner PayPal, envoyez `provider: "paypal"` à [la création serveur](/docs/payments), avec le montant, la devise et une clé d’idempotence. PayPal doit être activé et le compte USD actif. L’API peut normaliser le champ `data.provider` en `carte` : cela ne veut pas dire que le paiement utilise Stripe.

Ouvrez `data.checkout_url` pour laisser Kobara gérer l’approbation PayPal. Dans une session SDK autorisant PayPal, `kobara.payments.start({ method: 'paypal' })` ouvre le checkout hébergé avec PayPal présélectionné, pas la modale carte. Ne créez pas vous-même la commande PayPal pour ce parcours.

Un retour ou une annulation navigateur ne suffit pas pour modifier la commande. Vérifiez le statut [côté serveur](/docs/webhooks). La disponibilité du flux API direct en Sandbox n’est pas établie ; ne testez pas ce point avec un paiement Live non prévu.
