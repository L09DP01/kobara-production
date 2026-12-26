(function () {
  'use strict';
  const options = {
    card: ['Carte bancaire', ['visa', 'mastercard', 'amex']],
    paypal: ['PayPal', ['paypal']]
  };

  function mount(target, payment) {
    const node = typeof target === 'string' ? document.querySelector(target) : target;
    if (!node) throw new Error('Emplacement Kobara introuvable.');
    node.replaceChildren();
    const url = new URL(payment.checkout_url);
    if (payment.provider === 'paypal' && url.origin === 'https://www.paypal.com' && !url.username && !url.password && url.searchParams.get('token')) {
      const link = document.createElement('a');
      link.href = url.href;
      link.textContent = 'PayPal';
      node.append(link);
      return;
    }
    if (url.origin !== 'https://pay.kobara.app' || url.username || url.password ||
        !/^\/checkout\/[a-zA-Z0-9_-]+$/.test(url.pathname) ||
        url.pathname !== '/checkout/' + payment.id || !Array.isArray(payment.available_methods)) {
      throw new Error('Session de paiement Kobara invalide.');
    }
    const group = document.createElement('div');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Moyen de paiement');
    group.style.cssText = 'display:grid;gap:10px;font:500 15px system-ui;max-width:480px';
    const estimate = payment.estimated_amount_usd;
    if (payment.currency === 'HTG' && Number.isFinite(estimate) && estimate > 0) {
      const total = document.createElement('small');
      total.textContent = Number(payment.amount).toLocaleString('fr-FR') + ' HTG ≈ ' +
        estimate.toFixed(2) + ' USD · Montant final au checkout';
      group.append(total);
    }
    let count = 0;
    for (const [method, [label, brands]] of Object.entries(options)) {
      if (method==='card'?!payment.available_methods.some(method=>['card','apple_pay','google_pay'].includes(method)):!payment.available_methods.includes(method)) continue;
      const link = document.createElement('a');
      url.searchParams.set('method', method);
      link.href = url.href;
      link.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:14px;background:white;color:#132336;border:1px solid #cdd5df;border-radius:8px;text-decoration:none';
      link.textContent = label;
      const logos = document.createElement('span');
      logos.style.cssText = 'display:flex;gap:8px;align-items:center';
      for (const brand of brands) {
        const img = document.createElement('img');
        img.src = 'https://kobara.app/payment-brands/' + brand + '.svg';
        img.alt = method === 'card' ? brand : '';
        img.style.cssText = 'width:auto;height:22px;max-width:64px;object-fit:contain';
        logos.append(img);
      }
      link.append(logos);
      group.append(link);
      count++;
    }
    if (!count) throw new Error('Aucun moyen compatible.');
    node.append(group);
  }
  window.KobaraCheckout = Object.freeze({mount});
})();
