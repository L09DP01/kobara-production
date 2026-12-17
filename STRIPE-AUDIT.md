# Kobara Payments : audit et recette

Branche de travail uniquement. Ne pas déployer en l'état.

## Diagnostic

Le lien Smartcore de 1 300 HTG a permis de sélectionner cinq options dans Chrome.
Aucune soumission. L'erreur générique provenait du traitement de toutes les réponses
non 2xx de POST /api/payments/stripe. Le statut précis de cette commande, les
bindings Cloudflare, les migrations appliquées et les logs ne sont pas disponibles.
Ne pas rejouer la commande. Rechercher le Ray ID de la requête POST originale.

Constats dans le dépôt : anciennes clés dépendantes du sélecteur KOBARA_STRIPE_MODE,
clé publique lue uniquement sous NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY, liens test
refusés, identifiant réutilisé après changement de moyen, détection par user-agent.
Examiner stripe_checkout_denied et stage sur les nouvelles demandes : request
(origine ou JSON), configuration, order_lookup, order, link, merchant, amount,
lock, intent, intent_state. Vérifier aussi les réponses 429 et la politique CSP.
La route attend un appel même origine, pas un appel direct du navigateur marchand.

## Préparation isolée

1. Utiliser une base sandbox et une URL HTTPS séparées. Vérifier la migration
   20261217090000_kobara_stripe.sql et le trigger on_payment_success. Appliquer
   20261217160000_stripe_events.sql puis 20261217170000_stripe_adjustments.sql en sandbox avant le code. RLS activée,
   tables réservées au serveur. Ne pas utiliser de données de production.
2. Fournir STRIPE_SECRET_KEY, STRIPE_PUBLISHABLE_KEY (alias historique
   NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY), STRIPE_WEBHOOK_SECRET et
   STRIPE_CONNECT_WEBHOOK_SECRET distincts. Préfixes concordants requis ;
   vérifier manuellement le compte Stripe associé. STRIPE_CONNECT_REDIRECT_URI
   est le retour HTTPS du dashboard. Les Account Links n'utilisent pas de client
   OAuth. STRIPE_CONNECT_CLIENT_ID, APP_URL et PAYMENT_URL ne remplacent pas
   les domaines codés dans les parcours existants. Ne pas suivre une URL live
   depuis une recette isolée.
3. STRIPE_FEE_BPS et STRIPE_FEE_FIXED_CENTS : défauts 350 et 80. Ne pas les
   changer sans aligner le tarif affiché et les conditions acceptées. Le mode
   centralisé live exige STRIPE_MARKETPLACE_APPROVED=true uniquement après
   autorisation effective du modèle par Stripe.
4. Connect US : activer Connect, configurer les informations de plateforme,
   activer les capacités nécessaires, faire compléter le parcours hébergé par le
   propriétaire et vérifier charges, payouts, transfers et validation admin.
   Le modèle existant est destination charges, pas direct charges. La désactivation
   locale ne révoque pas la relation chez Stripe.
5. Créer deux destinations HTTPS dans chaque environnement, jamais de secret partagé.
   Remplacer le domaine de référence par le domaine de recette pour les essais :
   - https://kobara.app/api/webhooks/stripe : payment_intent.succeeded,
     payment_intent.payment_failed, payment_intent.processing, payment_intent.canceled,
     refund.created, refund.updated, refund.failed, charge.refunded,
     charge.dispute.created, charge.dispute.updated, charge.dispute.closed.
   - https://kobara.app/api/webhooks/stripe/connect : événements des comptes
     connectés, account.updated. Vérifier les réponses et rejouer en sandbox.
6. Enregistrer pay.kobara.app et chaque domaine affichant Elements dans les domaines
   de paiement Stripe, séparément en sandbox et live. Activer les wallets.
   Le widget redirige, il ne collecte aucune carte. Pour un futur iframe, vérifier
   les deux origines, HTTPS, allow="payment" et la prise en charge navigateur.

## Contrat API

POST /v1/payments, Authorization: Bearer (clé de serveur Kobara avec payments:create),
Content-Type: application/json, Idempotency-Key stable pour la même opération.
Exemple de corps pour le checkout hébergé :

    {"amount":1300,"currency":"HTG","provider":"kobara","payment_methods":["card","apple_pay","google_pay","paypal","moncash","natcash"]}

payment_methods est facultatif. Pour les redirections success_url et cancel_url,
inscrire les origines HTTPS exactes dans kobara_checkout_origins par marchand
et environnement. Les anciens appels sans liste de moyens et sans origines
configurées gardent une compatibilité HTTPS sans liste blanche stricte.
Rediriger vers data.checkout_url. La réussite de la commande est vérifiée côté
serveur, jamais déduite de cette redirection. Pour le widget, utiliser provider
carte et passer data à KobaraCheckout.mount. Le widget reste réservé à carte,
Apple Pay, Google Pay et PayPal. Utiliser provider moncash ou natcash séparément.
L'authentification de production refuse les clés Kobara test : ne pas la contourner.

## Remboursements et litiges

Initier les remboursements et traiter les preuves de litige dans Stripe Dashboard.
Le webhook relit les remboursements réussis et les litiges chez Stripe puis
applique la différence par rapport à la révision précédente. En cas de conflit
de révision, vérifier la nouvelle livraison. Le journal des ajustements
est indexé par environnement et identifiant d'événement.

Politique proposée pour les comptes centralisés : réserver la part du net
correspondant au montant contesté, libérer cette part si le litige est gagné,
maintenir la retenue si perdu. Remboursement total : annulation du net crédité,
sans second débit par le trigger. Valider cette politique et les frais éventuels
avant production. Les frais additionnels de litige ne sont pas automatisés.
Pour Connect, vérifier manuellement les reprises de transfert et commissions
dans Stripe (connect_review). Aucun débit du portefeuille Kobara pour Connect
ou pour une commande sandbox. Les tests SQL utilisent un schéma minimal sans
les triggers de production : tester également sur une copie isolée du schéma complet.

## Retrait de NOWPayments

Avant bascule, rapprocher les anciennes factures et les retraits en cours.
Après rapprochement, couper les IPN externes et révoquer les secrets du
fournisseur dans chaque environnement. Ne pas effacer les écritures historiques.

## Critères avant mise en service

- Vérifier un build complet et la migration sur base isolée. Créer un marchand,
  un compte Connect et des liens distincts en test. Utiliser les cartes fournies
  par Stripe manuellement. Vérifier débit, crédit, refus, fonds insuffisants,
  champ invalide, 3DS accepté et annulé, reprise, double clic et double webhook.
- Tester HTG et USD, frais, taux verrouillé, expiration, commande payée, webhooks
  désordonnés, signature invalide, mobile et desktop, appareils avec/sans wallet,
  lien fixe et libre, API et widget. Aucun crédit retirable en sandbox.
- Vérifier séparément MonCash, NatCash et PayPal dans leurs environnements de test.
- Bloquants : confirmer la cause de production ; valider les ajustements avec
  Stripe Sandbox, les règlements et annulations. Tester la reprise des notifications après panne.
  Vérifier le parcours d'approbation PayPal, les origines historiques et la
  séparation des domaines API sandbox. Vérifier les wallets sur montant libre.
- Après validation explicite seulement : répéter la configuration live, confirmer
  l'accord de plateforme, tester les secrets de signature, valider les migrations,
  les comptes et les domaines, prévoir le retour arrière puis autoriser le déploiement.
