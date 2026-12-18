const messages:Record<string,string>={
  EXPIRED:'Cette demande de paiement a expiré. Revenez à votre commande.',
  PAYMENT_NOT_AVAILABLE:'Ce paiement ne peut plus être lancé. Vérifiez votre commande.',
  SESSION_UNAVAILABLE:'Votre session de paiement n’est plus disponible. Revenez à votre commande.',
  QUOTE_CHANGED:'Le montant a été actualisé. Fermez puis rouvrez le paiement pour le vérifier.',
  RATE_LIMIT:'Patientez quelques instants avant de réessayer.',
  card_declined:'Le paiement a été refusé. Essayez une autre carte ou un autre moyen de paiement.',
  expired_card:'Cette carte a expiré. Utilisez une autre carte.',
  incorrect_cvc:'Vérifiez le code de sécurité de votre carte.',
  invalid_cvc:'Vérifiez le code de sécurité de votre carte.',
  invalid_number:'Vérifiez le numéro de votre carte.',
  invalid_expiry_month:'Vérifiez la date d’expiration de votre carte.',
  invalid_expiry_year:'Vérifiez la date d’expiration de votre carte.',
  incomplete_number:'Complétez le numéro de votre carte.',
  incomplete_cvc:'Complétez le code de sécurité de votre carte.',
  incomplete_expiry:'Complétez la date d’expiration de votre carte.',
  payment_intent_authentication_failure:'L’authentification bancaire n’a pas abouti. Réessayez ou choisissez un autre moyen.',
};
export const PAYMENT_UNAVAILABLE='Le paiement ne peut pas être effectué pour le moment. Vérifiez votre commande avant de réessayer.';
export function paymentPublicMessage(error:unknown):string{
  const code=typeof error==='string'?error:error&&typeof error==='object'&&'code' in error?error.code:null;
  return typeof code==='string'&&Object.hasOwn(messages,code)?messages[code]:PAYMENT_UNAVAILABLE;
}
export function escapeTelegramText(value:unknown):string{
  return String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
