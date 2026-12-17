"use server";
/* eslint-disable @typescript-eslint/no-explicit-any -- Payment rows and provider errors are runtime-shaped. */

import { createAdminClient } from "@/utils/supabase/admin";
import { getMerchantCurrentPlan } from "@/lib/server/plans";
import { createPaymentGateway, getPaymentProviderConfig } from "@/lib/server/payments/gateway";
import {
  createPaymReference,
  getNatcashProcessor,
  normalizePaymAmount,
  withPaymentRoutingMetadata,
  sanitizePaymentRedirectUrl,
} from "@/lib/payment-routing";
import { PayPalService } from "@/lib/server/payments/paypal";
import { canCreatePayment } from "@/lib/server/access";
import { convertPaymentAmountToUsd } from "@/lib/nowpayments";
import { isNowPaymentsConfigured } from "@/lib/server/payments/nowpayments";
import { isMerchantPaymentMethodEnabled } from "@/lib/server/payments/merchant-payment-methods";
import { canCollectShopifyOrder, matchesShopifyCollectionAmount, shopifyExchangeRate } from '@/lib/shopify-policy';
import { simulateReviewPayment } from '@/lib/server/shopify-review';

function paymentLimitError(limit?: number, used?: number) {
  const normalizedLimit = Number(limit || 0);
  const normalizedUsed = Number(used ?? normalizedLimit);
  return `Ce marchand a atteint sa limite mensuelle de paiements (${normalizedUsed}/${normalizedLimit}). Aucun autre paiement ne peut être accepté avant le mois prochain ou le changement de plan.`;
}

export async function processPayment(formData: FormData) {
  // Use admin client to bypass RLS for public operations
  const supabaseAdmin = createAdminClient();

  const paymentLinkId = formData.get('paymentLinkId') as string;
  const merchantId = formData.get('merchantId') as string;
  const amountStr = formData.get('amount') as string;
  const customerName = formData.get('customerName') as string;
  const customerEmail = (formData.get('customerEmail') as string || '').trim().toLowerCase();
  const customerPhone = formData.get('customerPhone') as string;
  const customerAddress = formData.get('customerAddress') as string;

  const requestedProvider = (formData.get('provider') as string || 'moncash').toLowerCase();
  const isInternational = ['carte', 'card', 'paypal', 'apple_pay', 'google_pay'].includes(requestedProvider);
  const isCrypto = requestedProvider === 'crypto';
  const provider = isInternational ? 'paypal' : requestedProvider;
  const paymentSource = requestedProvider === 'carte' ? 'card' : requestedProvider;

  if (provider !== 'moncash' && provider !== 'natcash' && provider !== 'paypal' && provider !== 'crypto') {
    throw new Error("Fournisseur de portefeuille inconnu");
  }

  if (!paymentLinkId || !merchantId || !amountStr || !customerName || !customerEmail || !customerPhone) {
    throw new Error("Informations manquantes");
  }

  // 1. Fetch Payment Link to check settings
  const { data: linkInfo } = await supabaseAdmin
    .from('payment_links')
    .select('amount, metadata, environment, slug, merchant_id, status, expires_at')
    .eq('id', paymentLinkId)
    .single();

  if (!linkInfo) {
    throw new Error("Lien de paiement invalide");
  }
  if (linkInfo.merchant_id !== merchantId) {
    throw new Error("Lien de paiement invalide");
  }
  if (linkInfo.status !== 'active' || (linkInfo.expires_at && Date.parse(linkInfo.expires_at) <= Date.now())) {
    throw new Error("Ce lien de paiement n'est plus disponible.");
  }
  const simulation = await simulateReviewPayment({ ...linkInfo, id: paymentLinkId }, amountStr);
  if (simulation) {
    const { headers } = await import('next/headers');
    const host = (await headers()).get('host') || '';
    return { redirectUrl: host.startsWith('pay.') ? simulation.redirectUrl.replace(/^\/pay/, '') : simulation.redirectUrl };
  }
  if (linkInfo.metadata?.source === 'shopify') {
    const { data: order } = await supabaseAdmin.from('shopify_orders')
      .select('installation_id, kobara_status, total_amount, currency, raw_order').eq('payment_link_id', paymentLinkId)
      .eq('merchant_id', merchantId).maybeSingle();
    if (!order || order.kobara_status !== 'payment_link_ready' || !canCollectShopifyOrder(order.raw_order || {})
      || !matchesShopifyCollectionAmount(order, linkInfo.amount, shopifyExchangeRate(linkInfo.metadata?.exchange_rate))) {
      return { error: "Cette commande Shopify nécessite une vérification avant paiement.", code: 'SHOPIFY_ORDER_MISMATCH' };
    }
    const { data: installation } = await supabaseAdmin.from('shopify_installations').select('id')
      .eq('id', order.installation_id).eq('merchant_id', merchantId).eq('status', 'active').maybeSingle();
    if (!installation) throw new Error("La boutique Shopify n'est plus connectée.");
    if (isInternational || isCrypto) throw new Error("Cette commande Shopify accepte uniquement les paiements locaux en HTG.");
  }

  if (!await isMerchantPaymentMethodEnabled(merchantId, requestedProvider)) {
    throw new Error("Ce moyen de paiement n'est pas activé pour ce marchand.");
  }

  if (linkInfo.environment !== 'live') {
    throw new Error("Ce lien Sandbox doit etre utilise sur test.kobara.app.");
  }

  const { data: verifiedMerchant } = await supabaseAdmin
    .from('merchants')
    .select('kyc_status, status, account_access')
    .eq('id', merchantId)
    .maybeSingle();

  if (
    verifiedMerchant?.kyc_status !== 'approved'
    || verifiedMerchant.status === 'suspended'
    || ['suspended', 'permanently_closed'].includes(verifiedMerchant.account_access || '')
  ) {
    throw new Error("Ce marchand ne peut pas accepter de paiements pour le moment.");
  }

  let accessCheck;
  try {
    accessCheck = await canCreatePayment(merchantId, 'live');
  } catch (error) {
    console.error(JSON.stringify({
      event: 'payment_link_quota_check_failed',
      merchant_id: merchantId,
      message: error instanceof Error ? error.message : String(error),
    }));
    return {
      error: "Impossible de vérifier la disponibilité de ce paiement. Veuillez réessayer dans quelques instants.",
      code: 'PAYMENT_LIMIT_CHECK_UNAVAILABLE',
    };
  }
  if (!accessCheck.allowed) {
    if (accessCheck.reason === 'payment_limit_reached') {
      return {
        error: paymentLimitError(accessCheck.limit, accessCheck.used),
        code: 'PAYMENT_LIMIT_REACHED',
      };
    }
    if (accessCheck.reason === 'subscription_expired') {
      return { error: "L'abonnement de ce marchand a expiré et sa limite de paiements est atteinte.", code: 'SUBSCRIPTION_EXPIRED' };
    }
    return { error: "Ce marchand ne peut pas accepter de paiements pour le moment.", code: accessCheck.reason.toUpperCase() };
  }

  if (isInternational) {
    const { data: merchant } = await supabaseAdmin
      .from('merchants')
      .select('id, paypal_enabled, has_usd_account')
      .eq('id', merchantId)
      .maybeSingle();
    const usdAccount = await PayPalService.getMerchantUsdAccountState(merchant);
    if (!usdAccount.isActive) {
      throw new Error("Les paiements internationaux ne sont pas disponibles pour ce marchand.");
    }
  }

  if (isCrypto && !isNowPaymentsConfigured()) {
    throw new Error("Les paiements crypto sont temporairement indisponibles.");
  }

  const paymentProviderConfig = await getPaymentProviderConfig();
  if (linkInfo.metadata?.source === 'shopify' && provider === 'natcash'
    && getNatcashProcessor(paymentProviderConfig) === 'paym' && !Number.isInteger(Number(linkInfo.amount))) {
    return { error: 'NatCash exige un montant entier en HTG. Choisissez MonCash pour régler ce montant exact.', code: 'SHOPIFY_NATCASH_FRACTIONAL_AMOUNT' };
  }

  // Determine base amount (if link has a fixed amount, use it to avoid tampering)
  const productAmount = linkInfo.amount ? Number(linkInfo.amount) : parseFloat(amountStr);
  const shippingFee = (linkInfo.metadata?.collect_address && linkInfo.metadata?.shipping_fee) ? Number(linkInfo.metadata.shipping_fee) : 0;
  const baseAmount = productAmount + shippingFee;

  if (isNaN(baseAmount) || baseAmount < 10) {
    throw new Error("Montant invalide. Le montant minimum est de 10 HTG.");
  }
  
  const { plan } = await getMerchantCurrentPlan(merchantId);
  const feePercent = isCrypto ? 0.03 : 0.039;
  
  const passFeesToCustomer = linkInfo.metadata?.pass_fees_to_customer === true;

  let grossAmount = baseAmount;
  let feeAmount = 0;
  let netAmount = 0;

  if (passFeesToCustomer) {
    grossAmount = parseFloat((baseAmount / (1 - feePercent)).toFixed(2));
    feeAmount = parseFloat((grossAmount - baseAmount).toFixed(2));
    netAmount = baseAmount;
  } else {
    feeAmount = parseFloat((baseAmount * feePercent).toFixed(2));
    netAmount = parseFloat((baseAmount - feeAmount).toFixed(2));
    grossAmount = baseAmount;
  }

  // NatCash Merchant Pay rejects fractional HTG amounts with
  // ERR_PARAMETERS_INVALID. Keep every persisted amount aligned with the
  // integer amount sent to Pay'm so later verification remains exact.
  if (
    provider === 'natcash' &&
    getNatcashProcessor(paymentProviderConfig) === 'paym' &&
    !Number.isInteger(grossAmount)
  ) {
    grossAmount = normalizePaymAmount(provider, grossAmount);
    if (passFeesToCustomer) {
      feeAmount = parseFloat((grossAmount - baseAmount).toFixed(2));
      netAmount = baseAmount;
    } else {
      feeAmount = parseFloat((grossAmount * feePercent).toFixed(2));
      netAmount = parseFloat((grossAmount - feeAmount).toFixed(2));
    }
  }

  // 1. Find or Create Customer
  let customerId = null;
  let { data: existingCustomer } = await supabaseAdmin
    .from('customers')
    .select('id')
    .eq('merchant_id', merchantId)
    .eq('environment', linkInfo.environment)
    .eq('phone', customerPhone)
    .maybeSingle();

  if (!existingCustomer) {
    const { data: customerByEmail } = await supabaseAdmin
      .from('customers')
      .select('id')
      .eq('merchant_id', merchantId)
      .eq('environment', linkInfo.environment)
      .eq('email', customerEmail)
      .maybeSingle();
    existingCustomer = customerByEmail;
  }

  if (existingCustomer) {
    customerId = existingCustomer.id;
    await supabaseAdmin.from('customers').update({ name: customerName, email: customerEmail, phone: customerPhone }).eq('id', customerId);
  } else {
    const { data: newCustomer, error: createError } = await supabaseAdmin
      .from('customers')
      .insert({
        merchant_id: merchantId,
        name: customerName,
        email: customerEmail,
        phone: customerPhone,
        wallet: customerPhone,
        environment: linkInfo.environment
      })
      .select('id')
      .single();
      
    if (newCustomer) {
      customerId = newCustomer.id;
    } else {
      console.error("Erreur création client public", createError);
    }
  }

  // 1.5 Fetch Merchant name for reference code prefix
  const { data: merchantData } = await supabaseAdmin.from('merchants').select('business_name').eq('id', merchantId).single();
  const businessName = merchantData?.business_name || 'KBR';
  const prefix = businessName.toUpperCase().replace(/[^A-Z]/g, '').substring(0, 3).padEnd(3, 'X');
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const digits = '0123456789';
  const getRandom = (charset: string) => charset.charAt(Math.floor(Math.random() * charset.length));
  
  const randomPart = getRandom(digits) + getRandom(letters) + getRandom(letters) + getRandom(digits) + getRandom(digits);
  const referenceCode = prefix + randomPart;

  let payment: any = null;
  let txRef: string = '';

  // A provider reference is single-use. Keep previous pending attempts intact so
  // late provider callbacks can still be matched to their original payment.
  {
    const externalRef = crypto.randomUUID();
    txRef = createPaymReference('KOB');
    const expiresAt = new Date(Date.now() + (isCrypto ? 20 : 15) * 60 * 1000).toISOString();
    const amountUsd = isCrypto
      ? convertPaymentAmountToUsd(grossAmount, 'HTG', paymentProviderConfig.paypal_htg_per_usd)
      : null;
    const feeAmountUsd = amountUsd === null ? null : Number((amountUsd * feePercent).toFixed(2));
    const netAmountUsd = amountUsd === null || feeAmountUsd === null
      ? null
      : Number((amountUsd - feeAmountUsd).toFixed(2));

    const { data: newPayment, error: paymentError } = await supabaseAdmin
      .from('payments')
      .insert({
        merchant_id: merchantId,
        customer_id: customerId,
        payment_link_id: paymentLinkId,
        kobara_reference: txRef,
        reference_code: referenceCode, // Short code for SMS Gateway
        bazik_transaction_id: externalRef,
        amount: grossAmount,
        fee_amount: feeAmount,
        net_amount: netAmount,
        currency: 'HTG',
        status: 'pending',
        provider,
        payment_method: provider,
        payment_source: isCrypto ? 'crypto' : undefined,
        amount_usd: amountUsd,
        fee_amount_usd: feeAmountUsd,
        net_amount_usd: netAmountUsd,
        environment: linkInfo.environment,
        expires_at: expiresAt,
        metadata: {
          ...(customerAddress ? { address: customerAddress } : {}),
          customer_name: customerName,
          customer_email: customerEmail,
          customer_phone: customerPhone,
          ...(isCrypto ? {
            payment_processor: 'nowpayments',
            htg_per_usd: paymentProviderConfig.paypal_htg_per_usd,
          } : {}),
        }
      })
      .select('id, metadata')
      .single();

    if (paymentError || !newPayment) {
      console.error("Erreur de création de paiement:", paymentError);
      const quotaMatch = paymentError?.message?.match(/payment_limit_reached:(\d+):(\d+)/);
      if (quotaMatch) {
        return {
          error: paymentLimitError(Number(quotaMatch[1]), Number(quotaMatch[2])),
          code: 'PAYMENT_LIMIT_REACHED',
        };
      }
      throw new Error("Erreur lors de l'initialisation du paiement");
    }

    payment = newPayment;
  }

  // Determine basePath for redirects based on domain
  const { headers } = await import("next/headers");
  const headersList = await headers();
  const host = headersList.get("host") || "";
  const isPaySubdomain = host === "pay.kobara.app" || host.startsWith("pay.");
  const basePath = isPaySubdomain ? "" : "/pay";

  const publicPaymentPath = `${basePath}/${linkInfo.slug || paymentLinkId}`;
  try {
    if (isCrypto) {
      const { notifyPaymentCreated } = await import('@/lib/server/notifications');
      try {
        const { data: merchant } = await supabaseAdmin.from('merchants').select('email').eq('id', merchantId).single();
        if (merchant?.email) await notifyPaymentCreated(merchantId, merchant.email, grossAmount, 'HTG', payment.id);
      } catch (notificationError) {
        console.error("Notification failed", notificationError);
      }
      return { redirectUrl: `${basePath}/checkout/${payment.id}` };
    }

    const methodTypeValue = (formData.get('methodType') as string) || '';
    let methodType: 'web' | 'ussd' = methodTypeValue === 'ussd' ? 'ussd' : 'web';
    if (provider === 'moncash' && !methodTypeValue) {
      if (paymentProviderConfig.active_provider === 'paym' && !paymentProviderConfig.paym_moncash_web && paymentProviderConfig.paym_moncash_ussd) {
        methodType = 'ussd';
      }
    }
    if (isInternational) {
      await supabaseAdmin.from('payments').update({
        provider: paymentSource==='paypal'?'paypal':'carte',
        payment_method: paymentSource,
        payment_source: paymentSource,
        metadata: {
          ...(payment.metadata || {}),
          payment_processor: paymentSource==='paypal'?'paypal':'stripe',
          payment_source: paymentSource,
          customer_name: customerName,
          customer_email: customerEmail,
          customer_phone: customerPhone,
        },
      }).eq('id', payment.id).eq('status', 'pending');

      const { notifyPaymentCreated } = await import('@/lib/server/notifications');
      const { data: merchant } = await supabaseAdmin.from('merchants').select('email').eq('id', merchantId).single();
      if (merchant?.email) await notifyPaymentCreated(merchantId, merchant.email, grossAmount, 'HTG', payment.id);
      return {
        paymentId: payment.id,
        paymentMethod: paymentSource,
      };
    }

    const gatewayRes = await createPaymentGateway({
      amount: grossAmount,
      reference: txRef,
      provider: provider as 'moncash' | 'natcash' | 'paypal',
      paymentMethodType: methodType,
      phoneNumber: customerPhone,
      description: `Paiement pour ${customerName}`,
      environment: 'live',
    });

    const safePaymentUrl = sanitizePaymentRedirectUrl(gatewayRes.paymentUrl);

    const { error: routingUpdateError } = await supabaseAdmin.from('payments').update({
      provider,
      payment_method: gatewayRes.paymentMethod,
      bazik_order_id: gatewayRes.processor === 'bazik' ? gatewayRes.orderId : null,
      metadata: {
        ...withPaymentRoutingMetadata(payment.metadata, gatewayRes.route, gatewayRes.transactionId),
        is_ussd: gatewayRes.isUssd,
        customer_name: customerName,
        customer_email: customerEmail,
        customer_phone: customerPhone,
        ...(gatewayRes.processor === 'paym' && safePaymentUrl
          ? { provider_checkout_url: safePaymentUrl }
          : {}),
      },
    }).eq('id', payment.id);

    if (routingUpdateError) {
      throw new Error("Impossible d'enregistrer le fournisseur du paiement");
    }

    const { notifyPaymentCreated } = await import('@/lib/server/notifications');
    try {
      const { data: mData } = await supabaseAdmin.from('merchants').select('email').eq('id', merchantId).single();
      if (mData) {
        await notifyPaymentCreated(merchantId, mData.email, grossAmount, 'HTG', payment.id);
      }
    } catch (notificationError) {
      console.error("Notification failed", notificationError);
    }

    if (gatewayRes.processor === 'sms_gateway') {
      return {
        redirectUrl: `${publicPaymentPath}/natcash?payment_id=${payment.id}`,
      };
    }

    if (gatewayRes.isUssd) {
      return {
        redirectUrl: `${basePath}/checkout/${payment.id}?mode=processing&method=${gatewayRes.paymentMethod}&phone=${encodeURIComponent(customerPhone)}`,
      };
    }

    if (safePaymentUrl) {
      console.info(JSON.stringify({
        event: 'payment_external_redirect',
        processor: gatewayRes.processor,
        wallet: provider,
        reference: txRef,
      }));
      return {
        redirectUrl: gatewayRes.processor === 'paym'
          ? `${basePath}/redirect/${payment.id}`
          : safePaymentUrl,
      };
    }

    throw new Error("Le fournisseur n'a pas retourné d'URL de paiement.");
  } catch (error: any) {
    console.error("Erreur d'initialisation du paiement:", error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    const failedProcessor = isCrypto
      ? 'nowpayments'
      : (provider === 'natcash' ? getNatcashProcessor(paymentProviderConfig) === 'paym' : paymentProviderConfig.active_provider === 'paym')
        ? 'paym'
        : provider === 'moncash'
          ? 'bazik'
          : 'sms_gateway';
    if (payment?.id) {
      await supabaseAdmin.from('payments').update({
        status: 'failed',
        provider,
        payment_method: provider,
        metadata: {
          ...(payment.metadata || {}),
          payment_processor: failedProcessor,
          wallet_provider: provider,
          provider_error: errorMessage,
          customer_name: customerName,
          customer_email: customerEmail,
          customer_phone: customerPhone,
          ...(isCrypto ? {
            payment_processor: 'nowpayments',
            htg_per_usd: paymentProviderConfig.paypal_htg_per_usd,
          } : {}),
        },
      }).eq('id', payment.id);
    }
    return { error: errorMessage };
  }
}
