# White Label sans widget

Conservez votre checkout et vos propres boutons de paiement, sans monter le widget Kobara. Le SDK navigateur lance le parcours choisi : la modale Kobara pour les cartes et les portefeuilles éligibles, ou la redirection pour les autres moyens autorisés. Votre interface est personnalisable ; la modale sécurisée Kobara ne l'est pas.

Pour afficher automatiquement les moyens de paiement, utilisez plutôt [White Label avec modale](/docs/payment-sdk).

Après [création serveur de la session](/docs/direct-card), rendez ses données uniquement au navigateur autorisé. Dans ce module, `bindCardButton` reçoit cette session depuis votre application.

```html
<button type="button" id="pay-card" hidden>Payer par carte</button>
<p id="payment-status" role="status"></p>
<script src="https://kobara.app/v1/kobara.js"></script>
```

```js
async function bindCardButton(session) {
  const kobara = Kobara.initialize({
    sessionId: session.id, clientToken: session.client_token
  });
  const button = document.querySelector('#pay-card');
  const status = document.querySelector('#payment-status');
  const showError = () => { status.textContent = 'Paiement indisponible.'; };
  kobara.on('checkout.error', showError);
  kobara.on('payment.processing', () => {
    status.textContent = 'Vérification en cours.';
  });
  kobara.on('payment.succeeded', () => {
    status.textContent = 'Vérification de votre commande côté serveur.';
  });
  kobara.on('modal.closed', () => { button.disabled = false; });
  const methods = await kobara.paymentMethods.list();
  button.hidden = !methods.some(method => method.id === 'card');
  const open = () => {
    button.disabled = true;
    kobara.payments.start({ method: 'card' }).catch(() => {
      button.disabled = false;
      showError();
    });
  };
  button.addEventListener('click', open);
  return () => { button.removeEventListener('click', open); kobara.destroy(); };
}
```

Stylisez votre bouton, pas la modale. Sur `payment.succeeded`, votre application peut rafraîchir l’état de sa commande, mais seul son serveur décide de la livraison après [vérification](/docs/webhooks).
