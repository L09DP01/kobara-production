# SDK JavaScript et widget de paiement

Le SDK complète l’API existante. Le serveur du marchand crée d’abord un paiement avec `POST https://api.kobara.app/v1/payments`, selon le contrat de [création des paiements](/docs/payments). Les montants de cette API restent exprimés en unités principales : `1300` représente **1 300 HTG**, et non 13 HTG. Ne remplacez pas ce montant par `130000`.

Le serveur associe ensuite ce paiement à une session de navigateur. Ce deuxième appel ne crée aucun débit. Le navigateur ne transmet jamais de montant à une API de création de paiement.

## Préparer les domaines

Dans **Paramètres > Moyens de paiement > Configuration carte**, déclarez votre boutique et ses domaines HTTPS au moment de la demande d’activation. Un administrateur examine les domaines dans **Demandes USD**. Un sous-domaine constitue une origine différente et doit être déclaré séparément. Les caractères génériques ne sont pas autorisés. Modifier les domaines après approbation soumet à nouveau la configuration à validation.

Les domaines du widget ne se configurent pas dans un autre formulaire : ils proviennent de cette demande carte.

## Session serveur

Configurez `CHECKOUT_SESSION_SECRET` côté Kobara, avec un secret aléatoire indépendant de 32 caractères au minimum. Il ne doit jamais être fourni aux marchands ni au navigateur. Appliquez les migrations de sessions, domaines et widgets avant d’utiliser ces endpoints.

`POST /v1/checkout/sessions` accepte actuellement un **payment_id existant**, pas un montant. Voici le corps du contrat :

```json
{
  "payment_id": "IDENTIFIANT_UUID_DU_PAIEMENT",
  "origin": "https://votre-boutique.example",
  "order_reference": "ORDER-1001",
  "payment_methods": ["card", "apple_pay", "google_pay", "moncash", "natcash", "paypal"]
}
```

Envoyez ce corps depuis votre serveur, avec `Authorization: Bearer VOTRE_CLE_SECRETE` et `Content-Type: application/json`. Le paiement doit appartenir au marchand et à l’environnement de la clé. Demandez uniquement des moyens activés et autorisés. `widget_id` est optionnel et doit appartenir au même marchand et au même environnement.

La réponse contient `data.id`, `data.client_token`, `data.payment_id` et `data.expires_at`. Retournez uniquement les données nécessaires au navigateur de la commande authentifiée. Le jeton est un secret temporaire : ne l’insérez pas dans les logs, les paramètres d’URL, les outils d’analyse ou le stockage persistant du navigateur. Répéter la même association retourne la même session ; changer sa configuration retourne `SESSION_CONFLICT`. Utilisez l’idempotence de l’API de paiement pour éviter de créer deux paiements en amont.

## Charger le SDK

La distribution implémentée utilise le domaine existant de Kobara, et ne nécessite pas de supposer que `js.kobara.app` est déjà configuré :

```html
<div id="kobara-payment-widget"></div>
<script src="https://kobara.app/v1/kobara.js"></script>
```

Après avoir récupéré la session depuis votre backend, initialisez l’instance :

```javascript
const kobara = Kobara.initialize({
  sessionId: session.id,
  clientToken: session.client_token
});
const unmount = await kobara.widget.mount({
  container: "#kobara-payment-widget"
});
```

Cette version utilise le jeton de session, pas une clé API secrète ni une clé publique fictive. Les identifiants publics de widget ne sont pas des autorisations de paiement. Le serveur conserve le contrôle du paiement, du marchand, de l’origine, du montant et de l’environnement.

## Configuration du widget

Dans **Développeurs > Widgets de paiement**, créez une configuration et copiez son identifiant dans l’appel serveur de session avec `widget_id`. Choisissez le nom, les moyens proposés, leur ordre, la couleur, l’arrondi, la disposition et le thème. Les moyens du widget sont filtrés par les autorisations marchandes et la session. Un changement s’applique au prochain chargement du widget ; le marchand n’a pas à réinstaller le script. Les URL de retour sont celles du paiement créé côté serveur, pas des URL arbitraires injectées dans le SDK.

## Intégration sans widget

```javascript
const methods = await kobara.paymentMethods.list();
for (const method of methods) {
  const button = document.createElement("button");
  button.textContent = method.display_name;
  button.addEventListener("click", () => {
    kobara.payments.start({ method: method.id }).catch(showError);
  });
  document.querySelector("#payment-methods").append(button);
}
```

`card`, `apple_pay` et `google_pay` ouvrent le modal sécurisé Kobara. `moncash`, `natcash` et `paypal` ouvrent le checkout hébergé existant avec le moyen présélectionné ; le parcours fournisseur reste géré par le checkout. Cette version ne prétend pas initialiser directement les fournisseurs depuis le SDK.

## Modal propriétaire

Les liens de paiement et le widget SDK proposent jusqu'à quatre catégories : **Carte bancaire**, **PayPal**, **MonCash** et **NatCash**. Dans **Paramètres > Moyens de paiement > Carte bancaire**, le marchand peut activer séparément les cartes, Apple Pay et Google Pay, selon son éligibilité. La catégorie disparaît si aucune de ces options n'est utilisable.

Pour un checkout personnalisé, `paymentMethods.list()` renvoie une entrée `card` dont `options` indique les options disponibles (`card`, `apple_pay`, `google_pay`). Appelez `kobara.payments.start({ method: 'card' })` pour ouvrir la même modale Kobara que sur un lien de paiement, y compris lorsque seul un portefeuille est disponible. La catégorie `card` ne donne pas accès à une option désactivée : chaque option est vérifiée côté serveur. PayPal, MonCash et NatCash conservent leurs redirections existantes.

Le widget est personnalisable, pas la modale Kobara. Les portefeuilles éligibles apparaissent dans la modale, au-dessus du formulaire Stripe si la saisie de carte est autorisée. Fermer la modale ne confirme rien. Après authorization, Kobara vérifie le statut côté serveur ; un paiement encore en cours reste en attente et ne doit pas déclencher la livraison.

Le contenu du modal est servi dans une iframe Kobara. Le marchand ne peut pas lui transmettre de couleurs, de police, de HTML, de JavaScript ou de formulaire carte personnalisé. La personnalisation du widget ne s’applique jamais au modal. Les champs sensibles sont des Stripe Elements. Le montant débité et sa conversion éventuelle sont obtenus du serveur et affichés avant confirmation.

Les wallets sont interrogés via Stripe Express Checkout dans le contexte Kobara. Un iPhone seul ne garantit pas la disponibilité d’Apple Pay. Vérifiez le navigateur, Wallet, la devise, l’activation Stripe et l’enregistrement du domaine **kobara.app**, où se trouve l’iframe. Conservez aussi l’enregistrement de **pay.kobara.app** pour les checkouts hébergés. Les portefeuilles intégrés exigent un navigateur compatible avec les paiements en iframe et la permission `payment`.

## Événements et vérification

Les événements implémentés sont `checkout.ready`, `payment_method.selected`, `modal.opened`, `modal.closed`, `payment.requires_action`, `payment.processing`, `payment.succeeded`, `payment.failed`, `payment.canceled`, `payment.expired`, `payment.refunded` et `checkout.error`.

Fermer le modal ne signifie jamais que la commande est payée. Le SDK vérifie le statut enregistré par Kobara avec un nombre limité de lectures. À l’issue de cette période, un résultat encore incertain reste en attente. Il peut être relu avec `kobara.payments.status()` ou revérifié avec `kobara.payments.verify()`.

```javascript
kobara.on("payment.processing", showVerification);
kobara.on("payment.succeeded", async event => {
  // Votre serveur doit authentifier la commande et vérifier directement Kobara.
  await verifyOrderOnYourServer(event.payment_id);
});
kobara.on("checkout.error", event => showError(event.message));
// Lors du démontage de votre page React ou de votre checkout :
// unmount(); kobara.destroy();
```

Ces fonctions d’interface (`showError`, `showVerification`, `verifyOrderOnYourServer`) appartiennent à votre application ; elles ne sont pas des méthodes SDK. Ne livrez jamais sur la seule base d’un événement JavaScript. Vérifiez côté serveur le marchand, l’environnement, l’identifiant, la devise et le montant attendu. Utilisez les [webhooks signés](/docs/webhooks) pour la confirmation indépendante du navigateur, les remboursements et les litiges.

## Sandbox et validation

Les sessions peuvent être associées à des paiements `test` ou `live` et ne mélangent pas leurs données. Leur authentification accepte explicitement les clés de test, sans modifier le comportement Live de l’API historique. Cette version ne transforme pas l’API historique de création en API Sandbox : créez le paiement test via les parcours Sandbox existants. Ne documentez pas une nouvelle API de création Sandbox tant qu’elle n’a pas été validée.

Les tests de protocole local ne constituent pas un paiement Stripe réel. Avant mise en production, exécutez les scénarios carte, refus, 3DS, wallets sur appareils compatibles, fermeture et reprise, notification signée et rapprochement avec vos propres clés Sandbox. Aucun débit Live n’est nécessaire pour ces vérifications.
