# PayPal

Pour initier un paiement PayPal, envoyez `provider: "paypal"` à [la création serveur](/docs/payments), avec le montant en unités principales (1300 HTG = 1300 gourdes), la devise et une clé d’idempotence. PayPal doit être disponible et activé pour votre compte marchand USD.

```bash
curl --fail-with-body https://api.kobara.app/v1/payments \
  -H "Authorization: Bearer ${KOBARA_API_KEY}" \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: order-1042-paypal-1' \
  --data '{"amount":1300,"currency":"HTG","provider":"paypal"}'
```

Conservez `data.id` et redirigez vers `data.checkout_url` (également `data.payment_url`). La réponse contient `data.provider: "paypal"` et l'URL officielle d'approbation PayPal. Kobara convertit si nécessaire le montant en USD au taux verrouillé du marchand ou au taux par défaut ; `data.exchange_rate` documente le taux appliqué. Ne reconstruisez pas l'URL et ne créez pas vous-même une commande PayPal.

Extrait illustratif de réponse HTTP 200 :

```json
{"status":"success","data":{"id":"10000000-0000-4000-8000-000000000001","provider":"paypal","status":"pending","checkout_url":"https://www.paypal.com/checkoutnow?token=EXEMPLE"}}
```

L'URL ci-dessus n'est pas un lien de paiement réel. Utilisez exclusivement celle renvoyée pour votre commande.

Sur un lien de paiement ou le checkout unifié (`provider: "kobara"`), sélectionnez PayPal puis Continuer : le navigateur ouvre PayPal. La carte bancaire seule ouvre la modale Kobara. Dans une session SDK autorisant PayPal, `kobara.payments.start({ method: 'paypal' })` déclenche également une redirection officielle.

L'approbation PayPal permet à Kobara de capturer l'ordre associé au paiement, puis de vérifier son règlement avant le retour de succès. Une annulation ramène au checkout Kobara ; elle ne confirme pas un échec définitif. Si l'initialisation PayPal échoue, l'API peut retourner HTTP 503 avec `code: "PAYPAL_UNAVAILABLE"` et l'identifiant déjà créé : vérifiez ce paiement avant une nouvelle tentative. La même clé d'idempotence restitue la réponse enregistrée.

Un retour ou une annulation navigateur ne suffit pas pour modifier la commande. Vérifiez le statut [côté serveur](/docs/webhooks). La disponibilité du flux API direct en Sandbox n’est pas établie ; ne testez pas ce point avec un paiement Live non prévu.
