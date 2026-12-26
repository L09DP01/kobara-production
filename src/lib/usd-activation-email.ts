import { escapeEmailHtml } from '@/lib/server/email/template';

export function usdActivationEmail(name: string) {
  const subject = 'Les paiements par carte bancaire arrivent sur votre compte Kobara !';
  const greeting = `Bonjour ${name || 'cher marchand'},`;
  const paragraphs = [
    'Votre accès au compte USD Kobara est désormais disponible. Préparez-vous à accepter les paiements par carte de débit et de crédit, ainsi qu’Apple Pay et Google Pay selon leur disponibilité.',
    'Connectez-vous à votre espace marchand, créez votre compte USD si nécessaire, puis configurez les paiements par carte dans Paramètres > Moyens de paiement.',
    'L’encaissement par carte reste soumis à la validation de votre demande et aux conditions applicables. Notre équipe est disponible pour vous accompagner.',
  ];
  const url = 'https://dashboard.kobara.app/settings?tab=paymentMethods';
  const cta = 'Configurer mon compte USD';
  return {
    subject,
    text: [greeting, ...paragraphs, `${cta} : ${url}`, 'L’équipe Kobara'].join('\n\n'),
    html: `<h1>${escapeEmailHtml(subject)}</h1><p>${escapeEmailHtml(greeting)}</p>${paragraphs.map(p => `<p>${escapeEmailHtml(p)}</p>`).join('')}<p><a href="${url}" style="display:inline-block;background:#ff7a1a;color:white;padding:12px 20px;border-radius:6px;text-decoration:none">${cta}</a></p><p>L’équipe Kobara</p>`,
  };
}
