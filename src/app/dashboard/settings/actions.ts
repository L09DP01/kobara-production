'use server'
/* eslint-disable @typescript-eslint/no-explicit-any -- Settings JSON and legacy session claims are runtime-shaped. */

import { auth } from "@/auth";
import { createAdminClient } from "@/utils/supabase/admin";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { getCurrentUserAndMerchant as getAuthUserAndMerchant } from "@/utils/supabase/auth-helper";
import { 
  notifyPasswordChange, 
  notify2faActivation, 
  notifyPlanActivation 
} from "@/lib/server/notifications";
import {
  BUSINESS_NAME_TAKEN_MESSAGE,
  getBusinessNameValidationError,
  isBusinessNameConflict,
  normalizeBusinessName,
} from "@/lib/business-name";
import { normalizeSixDigitCode } from '@/lib/two-factor';
import { getCurrentAccountSecurity, getAccountTelegramLink, getOwnedAccountMerchants } from '@/lib/server/account-settings';
import { createPartnerToken } from '@/lib/server/partners/tokens';
import { validCheckoutRate } from '@/lib/checkout-exchange';
import { PayPalService } from '@/lib/server/payments/paypal';

export async function updateMerchantCheckoutRate(rate: number | null) {
  try {
    const { merchant, userRole } = await getAuthUserAndMerchant();
    if (userRole !== 'owner' || merchant.kyc_status !== 'approved' || merchant.status !== 'active' ||
        !['active','live','limited_live'].includes(merchant.account_access ?? 'active') ||
        !(await PayPalService.getMerchantUsdAccountState(merchant)).isEnabled) {
      return { ok: false as const, error: 'Le compte USD doit être autorisé.' };
    }
    if (rate !== null && !validCheckoutRate(rate)) return { ok: false as const, error: 'Taux invalide : entre 1 et 1 000 HTG, quatre décimales maximum.' };
    const query = createAdminClient().from('merchant_checkout_exchange_rates');
    const { error } = rate === null ? await query.delete().eq('merchant_id', merchant.id) :
      await query.upsert({ merchant_id: merchant.id, htg_per_usd: rate, updated_at: new Date().toISOString() });
    if (error) throw error;
    revalidatePath('/dashboard/settings');
    return { ok: true as const };
  } catch {
    return { ok: false as const, error: 'Impossible d’enregistrer le taux de conversion.' };
  }
}
import {
  getMerchantPaymentMethodState,
  MERCHANT_PAYMENT_METHODS,
  normalizeMerchantPaymentMethods,
  type MerchantPaymentMethod,
} from '@/lib/server/payments/merchant-payment-methods';

export async function updatePaymentMethodSetting(method: MerchantPaymentMethod, enabled: boolean) {
  try {
    const { merchant, userRole } = await getAuthUserAndMerchant();
    if (userRole !== 'owner') {
      return { ok: false as const, error: "Seul le propriétaire peut modifier les moyens de paiement." };
    }
    if (!MERCHANT_PAYMENT_METHODS.includes(method)) {
      return { ok: false as const, error: 'Moyen de paiement invalide.' };
    }

    const currentState = await getMerchantPaymentMethodState(merchant.id);
    const preferenceOnly = currentState.marketplacePending && ['card', 'apple_pay', 'google_pay'].includes(method);
    if (enabled && !currentState.eligible[method] && !preferenceOnly) {
      return { ok: false as const, error: 'Ce moyen de paiement nécessite une configuration supplémentaire avant son activation.' };
    }

    const admin = createAdminClient();
    const { data: currentSettings, error: readError } = await admin
      .from('settings')
      .select('settings_json')
      .eq('merchant_id', merchant.id)
      .maybeSingle();
    if (readError) throw readError;

    const root = currentSettings?.settings_json && typeof currentSettings.settings_json === 'object'
      ? { ...currentSettings.settings_json }
      : {};
    const paymentMethods = normalizeMerchantPaymentMethods(root);
    paymentMethods[method] = enabled;
    const settingsJson = { ...root, payment_methods: paymentMethods };

    const { error } = currentSettings
      ? await admin.from('settings').update({ settings_json: settingsJson }).eq('merchant_id', merchant.id)
      : await admin.from('settings').insert({ merchant_id: merchant.id, settings_json: settingsJson });
    if (error) throw error;

    revalidatePath('/dashboard/settings');
    revalidatePath('/dashboard/payment-links');
    return { ok: true as const, state: await getMerchantPaymentMethodState(merchant.id) };
  } catch (error) {
    console.error('[PaymentMethods] Unable to update merchant setting:', error);
    return { ok: false as const, error: 'Impossible d’enregistrer ce moyen de paiement. Réessayez dans quelques instants.' };
  }
}

export async function updatePayoutSettings(savedMoncashNumber: string) {
  const { merchant } = await getAuthUserAndMerchant();

  const { data: currentSettings } = await createAdminClient().from('settings')
    .select('settings_json')
    .eq('merchant_id', merchant.id)
    .maybeSingle();

  const generalSettings = currentSettings?.settings_json || {};
  generalSettings.saved_moncash_number = savedMoncashNumber;

  const adminClient = createAdminClient();

  if (currentSettings) {
    const { error } = await adminClient
      .from('settings')
      .update({ settings_json: generalSettings })
      .eq('merchant_id', merchant.id);

    if (error) {
      throw new Error("Erreur lors de la mise à jour des paramètres de retrait");
    }
  } else {
    const { error } = await adminClient
      .from('settings')
      .insert({
        merchant_id: merchant.id,
        settings_json: generalSettings,
        security_json: { two_factor_method: 'none' },
        transaction_fee_percent: 3.9,
        settlement_method: 'manual'
      });

    if (error) {
      throw new Error("Erreur lors de la création des paramètres de retrait");
    }
  }

  revalidatePath('/dashboard/settings');
  revalidatePath('/dashboard/withdrawals');
}

export async function updateMerchantProfile(formData: {
  business_name: string;
  category: string;
  email: string;
  phone: string;
  first_name?: string;
  last_name?: string;
  logo_url?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  zipcode?: string;
}) {
  const { user, merchant } = await getAuthUserAndMerchant();
  const businessName = normalizeBusinessName(formData.business_name);
  const businessNameError = getBusinessNameValidationError(businessName);
  if (businessNameError) throw new Error(businessNameError);

  // 1. Update merchants table
  const { error: merchantError } = await createAdminClient().from('merchants')
    .update({
      business_name: businessName,
      category: formData.category,
      email: formData.email,
      phone: formData.phone,
      logo_url: formData.logo_url !== undefined ? formData.logo_url : merchant.logo_url,
      address: JSON.stringify({
        address: formData.address || '',
        city: formData.city || '',
        state: formData.state || '',
        country: formData.country || '',
        zipcode: formData.zipcode || ''
      })
    })
    .eq('id', merchant.id);

  if (merchantError) {
    if (isBusinessNameConflict(merchantError)) throw new Error(BUSINESS_NAME_TAKEN_MESSAGE);
    throw new Error("Erreur lors de la mise à jour du profil: " + merchantError.message);
  }

  // 2. Update users table if names are provided
  if (formData.first_name !== undefined || formData.last_name !== undefined) {
    const { error: userError } = await createAdminClient().from('users')
      .update({
        first_name: formData.first_name || '',
        last_name: formData.last_name || '',
        updated_at: new Date().toISOString()
      })
      .eq('id', user.id);

    if (userError) throw new Error("Erreur lors de la mise à jour des informations personnelles: " + userError.message);
  }

  revalidatePath('/dashboard/settings');
}

export async function updateNotificationSettings(notificationsJson: any) {
  const { merchant, userRole } = await getAuthUserAndMerchant();
  if (userRole !== 'owner') throw new Error('Seul le propriétaire peut modifier les notifications.');
  if (!notificationsJson || typeof notificationsJson !== 'object' || Array.isArray(notificationsJson)
    || Object.values(notificationsJson).some(value => typeof value !== 'boolean')) throw new Error('Préférences invalides.');
  const admin = createAdminClient();
  await getOrCreateSettings(admin, merchant.id);

  const { error } = await admin.from('settings')
    .update({ notifications_json: notificationsJson })
    .eq('merchant_id', merchant.id);

  if (error) throw new Error("Failed to update notification settings");
  if (typeof notificationsJson.marketing_promotions === 'boolean') {
    const email = String(merchant.email || '').toLowerCase();
    const result = notificationsJson.marketing_promotions
      ? await admin.from('promotion_suppressions').delete().eq('email', email)
      : await admin.from('promotion_suppressions').upsert({ email }, { onConflict: 'email' });
    if (result.error) throw new Error('Préférences promotionnelles indisponibles. Vérifiez la configuration.');
  }
  revalidatePath('/dashboard/settings');
}

export async function inviteTeamMember(email: string, role: string = 'developer') {
  const { merchant, userRole } = await getAuthUserAndMerchant();
  if (userRole !== 'owner') {
    throw new Error("Seul le propriétaire de l'entreprise peut inviter des membres.");
  }

  const cleanEmail = email.toLowerCase().trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) throw new Error("Adresse e-mail invalide.");
  if (!['developer', 'admin'].includes(role)) throw new Error("Rôle invalide.");

  const supabase = createAdminClient();

  // Check if owner's email
  const { data: ownerUser } = await supabase.from('users').select('email').eq('id', merchant.user_id).single();
  if (ownerUser?.email?.toLowerCase() === cleanEmail) {
    throw new Error("Le propriétaire de l'entreprise fait déjà partie de l'équipe.");
  }

  // Check existing membership
  const { data: existing } = await supabase
    .from('merchant_members')
    .select('id, status')
    .eq('merchant_id', merchant.id)
    .ilike('email', cleanEmail)
    .maybeSingle();

  if (existing) {
    if (existing.status === 'active') {
      throw new Error("Cet utilisateur est déjà un membre actif de l'équipe.");
    } else {
      throw new Error("Une invitation est déjà en attente pour cet e-mail. Vous pouvez utiliser 'Renvoyer'.");
    }
  }

  const { data: existingUser } = await supabase
    .from('users')
    .select('id, role')
    .ilike('email', cleanEmail)
    .maybeSingle();
  let developerAccountId: string | null = null;
  let developerStatus: string | null = null;
  if (role === 'developer' && existingUser) {
    const { data: developerAccount } = await supabase
      .from('developer_accounts')
      .select('id, status')
      .eq('user_id', existingUser.id)
      .maybeSingle();
    developerAccountId = developerAccount?.id || null;
    developerStatus = developerAccount?.status || null;
  }

  const { raw, hash } = createPartnerToken();
  const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
  const { data: newMember, error } = await supabase
    .from('merchant_members')
    .insert({
      merchant_id: merchant.id,
      email: cleanEmail,
      role: role || 'developer',
      status: 'pending',
      user_id: existingUser?.id || null,
      developer_account_id: developerAccountId,
      invite_token_hash: hash,
      invite_expires_at: expiresAt,
    })
    .select('id')
    .single();

  if (error) throw new Error("Erreur lors de la création de l'invitation: " + error.message);

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://kobara.app';
  const inviteLink = `${appUrl}/invite?token=${encodeURIComponent(raw)}`;

  const { sendTeamInviteEmail } = await import('@/lib/server/mail');
  const sent = await sendTeamInviteEmail({
    to: cleanEmail,
    businessName: merchant.business_name || 'Kobara',
    inviteLink,
    role: role || 'developer'
  });
  if (!sent.success) {
    await supabase.from('merchant_members').delete().eq('id', newMember.id).eq('merchant_id', merchant.id);
    throw new Error("L'invitation n'a pas pu être envoyée.");
  }

  revalidatePath('/dashboard/settings');
  return { success: true, memberId: newMember.id, developerStatus };
}

export async function removeTeamMember(memberId: string) {
  const { merchant, userRole } = await getAuthUserAndMerchant();
  if (userRole !== 'owner') {
    throw new Error("Seul le propriétaire peut retirer un membre de l'équipe.");
  }

  const supabase = createAdminClient();
  const { data: member } = await supabase
    .from('merchant_members')
    .select('id, developer_account_id')
    .eq('id', memberId)
    .eq('merchant_id', merchant.id)
    .maybeSingle();
  if (!member) throw new Error("Membre introuvable.");

  if (member.developer_account_id) {
    const now = new Date().toISOString();
    const { data: connections } = await supabase
      .from('developer_merchant_connections')
      .update({ status: 'revoked', revoked_at: now, withdrawal_access: false })
      .eq('merchant_id', merchant.id)
      .eq('developer_id', member.developer_account_id)
      .neq('status', 'revoked')
      .select('id');
    const connectionIds = (connections || []).map(connection => connection.id);
    if (connectionIds.length) {
      await supabase.from('api_keys').update({ revoked_at: now })
        .in('developer_connection_id', connectionIds).is('revoked_at', null);
    }
  }

  const { error } = await supabase
    .from('merchant_members')
    .delete()
    .eq('id', memberId)
    .eq('merchant_id', merchant.id);

  if (error) throw new Error("Erreur lors de la suppression du membre.");
  revalidatePath('/dashboard/settings');
  return { success: true };
}

export async function resendTeamInvite(memberId: string) {
  const { merchant, userRole } = await getAuthUserAndMerchant();
  if (userRole !== 'owner') {
    throw new Error("Seul le propriétaire peut renvoyer une invitation.");
  }

  const supabase = createAdminClient();
  const { data: member, error } = await supabase
    .from('merchant_members')
    .select('id, email, role, status')
    .eq('id', memberId)
    .eq('merchant_id', merchant.id)
    .single();

  if (error || !member) throw new Error("Membre introuvable.");
  if (member.status !== 'pending') throw new Error("Ce membre a déjà accepté l'invitation.");

  const { raw, hash } = createPartnerToken();
  const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
  const { error: tokenError } = await supabase.from('merchant_members').update({
    invite_token_hash: hash,
    invite_expires_at: expiresAt,
  }).eq('id', member.id).eq('merchant_id', merchant.id).eq('status', 'pending');
  if (tokenError) throw new Error("Impossible de renouveler l'invitation.");

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://kobara.app';
  const inviteLink = `${appUrl}/invite?token=${encodeURIComponent(raw)}`;

  const { sendTeamInviteEmail } = await import('@/lib/server/mail');
  const sent = await sendTeamInviteEmail({
    to: member.email,
    businessName: merchant.business_name || 'Kobara',
    inviteLink,
    role: member.role || 'developer'
  });
  if (!sent.success) throw new Error("L'invitation n'a pas pu être renvoyée.");

  return { success: true };
}

export async function setTeamDeveloperWithdrawalAccess(memberId: string, enabled: boolean) {
  const { user, merchant, userRole } = await getAuthUserAndMerchant();
  if (userRole !== 'owner') throw new Error("Seul le propriétaire peut modifier cette autorisation.");
  const supabase = createAdminClient();
  const { data: member } = await supabase.from('merchant_members')
    .select('developer_account_id, status').eq('id', memberId).eq('merchant_id', merchant.id).maybeSingle();
  if (!member?.developer_account_id || member.status !== 'active') throw new Error("Développeur actif introuvable.");
  const { data: connection, error } = await supabase.from('developer_merchant_connections').update({
    withdrawal_access: enabled,
    withdrawal_access_granted_at: enabled ? new Date().toISOString() : null,
    withdrawal_access_granted_by: enabled ? user.id : null,
  }).eq('merchant_id', merchant.id).eq('developer_id', member.developer_account_id)
    .neq('status', 'revoked').select('id').maybeSingle();
  if (error || !connection) throw new Error("Impossible de modifier cette autorisation.");
  if (!enabled) {
    await supabase.from('api_keys').update({ scopes: ['payments:create'] })
      .eq('developer_connection_id', connection.id).eq('created_by_type', 'developer').is('revoked_at', null);
  }
  await supabase.from('audit_logs').insert({
    merchant_id: merchant.id, user_id: user.id,
    action: enabled ? 'developer.withdrawals_granted' : 'developer.withdrawals_revoked',
    entity_type: 'developer_merchant_connections', entity_id: connection.id,
  });
  revalidatePath('/dashboard/settings');
  return { success: true };
}

export async function revokeTeamDeveloperApiKey(memberId: string, apiKeyId: string) {
  const { user, merchant, userRole } = await getAuthUserAndMerchant();
  if (userRole !== 'owner') throw new Error("Seul le propriétaire peut révoquer cette clé.");
  const supabase = createAdminClient();
  const { data: member } = await supabase.from('merchant_members')
    .select('developer_account_id').eq('id', memberId).eq('merchant_id', merchant.id).maybeSingle();
  if (!member?.developer_account_id) throw new Error("Développeur introuvable.");
  const { data: connection } = await supabase.from('developer_merchant_connections')
    .select('id').eq('merchant_id', merchant.id).eq('developer_id', member.developer_account_id)
    .neq('status', 'revoked').maybeSingle();
  if (!connection) throw new Error("Accès Developer introuvable.");
  const { data: key, error } = await supabase.from('api_keys').update({ revoked_at: new Date().toISOString() })
    .eq('id', apiKeyId).eq('merchant_id', merchant.id).eq('developer_connection_id', connection.id)
    .eq('created_by_type', 'developer').is('revoked_at', null).select('id').maybeSingle();
  if (error || !key) throw new Error("Clé Developer introuvable ou déjà révoquée.");
  await supabase.from('audit_logs').insert({
    merchant_id: merchant.id, user_id: user.id, action: 'developer.api_key_revoked',
    entity_type: 'api_keys', entity_id: apiKeyId, metadata: { developer_connection_id: connection.id },
  });
  revalidatePath('/dashboard/settings');
  revalidatePath('/dashboard/api-keys');
  return { success: true };
}

export async function updatePassword(password: string) {
  const session = await auth();
  const user = session?.user as any;
  if (!user) {
    throw new Error("Non autorisé");
  }

  if (password.length < 6) {
    throw new Error("Le mot de passe doit comporter au moins 6 caractères.");
  }

  const supabase = createAdminClient();
  const passwordHash = await bcrypt.hash(password, 10);

  const { error } = await supabase.from('users')
    .update({ password_hash: passwordHash })
    .eq('id', user.id);

  if (error) {
    throw new Error("Erreur lors de la mise à jour du mot de passe: " + error.message);
  }

  try {
    const { merchant: mData } = await getAuthUserAndMerchant();
    if (mData) {
      await notifyPasswordChange(mData.id, user.email);
    }
  } catch (e) { console.error("Notification failed", e); }

  return { success: true };
}

// -------------------------------------------------------------
// 2FA / MFA DUAL-METHOD & STEP-UP SERVER ACTIONS
// -------------------------------------------------------------

async function getOrCreateSettings(supabase: any, merchantId: string) {
  const adminClient = createAdminClient();
  const { data, error: selectError } = await adminClient.from('settings')
    .select('*')
    .eq('merchant_id', merchantId)
    .maybeSingle();

  if (selectError) {
    console.error("Failed to load settings row:", selectError);
    throw new Error("Impossible de charger les paramètres de sécurité");
  }
  if (data) return data;

  const { data: inserted, error: insertError } = await adminClient.from('settings')
    .insert({
      merchant_id: merchantId,
      transaction_fee_percent: 3.9,
      settlement_method: 'manual',
      security_json: { two_factor_method: 'none' }
    })
    .select()
    .single();

  if (insertError?.code === '23505') {
    const { data: concurrentRow, error: concurrentError } = await adminClient
      .from('settings')
      .select('*')
      .eq('merchant_id', merchantId)
      .single();
    if (!concurrentError && concurrentRow) return concurrentRow;
  }

  if (insertError || !inserted) {
    console.error("Failed to create settings row:", insertError);
    throw new Error("Impossible d'initialiser les paramètres de sécurité");
  }

  return inserted;
}

export async function sendEmailOtpAction() {
  const { user, merchant } = await getCurrentAccountSecurity();
  const { headers } = await import('next/headers');
  const headersList = await headers();
  
  const { LoginSecurityService } = await import('@/lib/server/security/login-context');
  const context = LoginSecurityService.extractContext(headersList);

  await LoginSecurityService.createSecurityChallenge({
    merchantId: merchant.id,
    userId: user.id,
    userEmail: user.email!,
    context,
  });

  return { success: true };
}

export async function verifyEmailOtpAction(code: string) {
  const { user, merchant } = await getCurrentAccountSecurity();
  const cookieStore = await cookies();
  const { headers } = await import('next/headers');
  const headersList = await headers();

  const { LoginSecurityService } = await import('@/lib/server/security/login-context');
  const context = LoginSecurityService.extractContext(headersList);

  const verification = await LoginSecurityService.verifySecurityChallenge({
    merchantId: merchant.id,
    userId: user.id,
    userEmail: user.email!,
    code,
    context,
  });

  if (!verification.success) {
    throw new Error(verification.error || "Le code saisi est incorrect ou a expiré.");
  }

  cookieStore.set({
    name: 'kbr_2fa_email_ok',
    value: 'true',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60,
    path: '/'
  });

  revalidatePath('/dashboard');
  revalidatePath('/dashboard/settings');
  return { success: true };
}

export async function generateTotpSecretAction() {
  const { user, merchant, supabase, security } = await getCurrentAccountSecurity();
  const speakeasy = (await import("speakeasy")).default;
  const QRCode = (await import("qrcode")).default;
  
  const secret = speakeasy.generateSecret({
    name: `Kobara (${user.email})`,
    issuer: 'Kobara',
    length: 20,
  });

  const qrCodeDataUrl = await QRCode.toDataURL(secret.otpauth_url!);

  await getOrCreateSettings(supabase, merchant.id);

  const updatedSecurity = {
    ...security,
    pending_totp_secret: secret.base32
  };

  const { data: savedSettings, error } = await createAdminClient().from('settings')
    .update({ security_json: updatedSecurity })
    .eq('merchant_id', merchant.id)
    .select('id')
    .maybeSingle();

  if (error || !savedSettings) throw new Error("Erreur lors de la génération du secret TOTP");

  return { secret: secret.base32, qrCodeDataUrl };
}

export async function verifyAndActivateTotpAction(token: string) {
  const { user, merchant, supabase, security } = await getCurrentAccountSecurity();
  const speakeasy = (await import("speakeasy")).default;
  await getOrCreateSettings(supabase, merchant.id);

  const pendingSecret = security.pending_totp_secret;
  if (!pendingSecret) {
    throw new Error("Aucune configuration TOTP en attente.");
  }

  const cleanToken = normalizeSixDigitCode(token);
  if (!cleanToken) {
    throw new Error("Le code TOTP doit comporter exactement 6 chiffres.");
  }

  const verified = speakeasy.totp.verify({
    secret: pendingSecret,
    encoding: 'base32',
    token: cleanToken,
    window: 1
  });

  if (!verified) {
    throw new Error("Le code de vérification est invalide ou expiré.");
  }

  const updatedSecurity = {
    ...security,
    two_factor_method: 'totp',
    totp_secret: pendingSecret,
    email_otp: null,
    pending_totp_secret: null
  };

  const { data: savedSettings, error } = await createAdminClient().from('settings')
    .update({ security_json: updatedSecurity })
    .eq('merchant_id', merchant.id)
    .select('id')
    .maybeSingle();

  if (error || !savedSettings) throw new Error("Erreur de sauvegarde de la configuration");

  const cookieStore = await cookies();
  cookieStore.set({
    name: 'kbr_2fa_totp_ok',
    value: 'true',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60,
    path: '/'
  });

  try {
    await notify2faActivation(merchant.id, user.email!, 'Application Authenticator');
  } catch (e) { console.error("Notification failed", e); }

  revalidatePath('/dashboard/settings');
  return { success: true };
}

export async function verifyTotpChallengeAction(code: string) {
  const { user, merchant, supabase, security } = await getCurrentAccountSecurity();
  const speakeasy = (await import("speakeasy")).default;
  const cookieStore = await cookies();
  const { headers } = await import('next/headers');
  const { authLimiter, getClientIp } = await import('@/lib/server/security/rate-limit');
  const headersList = await headers();
  const ip = getClientIp(headersList);
  const rateLimit = await authLimiter.limit(`totp:${merchant.id}:${ip}`);

  if (!rateLimit.success) {
    throw new Error("Trop de tentatives. Veuillez patienter quelques minutes avant de réessayer.");
  }

  await getOrCreateSettings(supabase, merchant.id);

  const secret = security.totp_secret;
  if (!secret) {
    throw new Error("L'application d'authentification n'est pas configurée pour ce compte.");
  }

  const cleanCode = normalizeSixDigitCode(code);
  if (!cleanCode) {
    throw new Error("Le code TOTP doit comporter exactement 6 chiffres.");
  }

  const verified = speakeasy.totp.verify({
    secret: secret,
    encoding: 'base32',
    token: cleanCode,
    window: 1
  });

  if (!verified) {
    throw new Error("Le code de vérification à 6 chiffres est invalide ou expiré.");
  }

  cookieStore.set({
    name: 'kbr_2fa_totp_ok',
    value: 'true',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60,
    path: '/'
  });

  return { success: true };
}

export async function deletePasskeyAction(passkeyId: string) {
  const { merchant, security } = await getCurrentAccountSecurity();

  const passkeys = security.passkeys || [];

  const updatedPasskeys = passkeys.filter((pk: any) => pk.id !== passkeyId);

  const { error } = await createAdminClient().from('settings')
    .update({ security_json: { ...security, passkeys: updatedPasskeys } })
    .eq('merchant_id', merchant.id);

  if (error) throw new Error("Erreur lors de la suppression de la clé biométrique");

  revalidatePath('/dashboard/settings');
  return { success: true };
}

export async function disable2faAction() {
  const { merchant, supabase, security } = await getCurrentAccountSecurity();
  const cookieStore = await cookies();

  await getOrCreateSettings(supabase, merchant.id);

  const updatedSecurity = {
    ...security,
    two_factor_method: 'none',
    email_otp: null,
    totp_secret: null,
    pending_totp_secret: null,
  };

  const { error } = await createAdminClient().from('settings')
    .update({ security_json: updatedSecurity })
    .eq('merchant_id', merchant.id);

  if (error) throw new Error("Impossible de désactiver le 2FA");

  cookieStore.delete('kbr_2fa_email_ok');
  cookieStore.delete('kbr_2fa_totp_ok');

  revalidatePath('/dashboard/settings');
  return { success: true };
}

/**
 * Récupère le statut de connexion Telegram du marchand
 */
export async function getTelegramLinkStatusAction() {
  const { user } = await getCurrentAccountSecurity();
  const link = await getAccountTelegramLink(user.id);

  return {
    linked: !!link,
    telegramUsername: link?.telegram_username || null,
    firstName: link?.first_name || null,
    notificationsEnabled: link?.notifications_enabled ?? false,
    linkedAt: link?.linked_at || null,
    botUsername: process.env.TELEGRAM_BOT_USERNAME || 'KobaraBot',
  };
}

/**
 * Génère un jeton sécurisé temporaire pour lier le compte Telegram
 */
export async function generateTelegramLinkTokenAction() {
  const { merchant } = await getCurrentAccountSecurity();
  const supabase = createAdminClient();
  const crypto = await import('crypto');

  // Générer un token unique à 32 caractères
  const token = `kbr_${crypto.randomBytes(16).toString('hex')}`;
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString(); // 15 minutes

  // Invalider les anciens tokens non utilisés
  await supabase
    .from('telegram_link_tokens')
    .delete()
    .eq('merchant_id', merchant.id);

  // Insérer le nouveau token
  const { error } = await supabase
    .from('telegram_link_tokens')
    .insert({
      merchant_id: merchant.id,
      token,
      expires_at: expiresAt,
    });

  if (error) {
    throw new Error("Impossible de générer le lien de connexion Telegram.");
  }

  const botUsername = process.env.TELEGRAM_BOT_USERNAME || 'KobaraBot';
  const telegramUrl = `https://t.me/${botUsername}?start=${token}`;

  return {
    token,
    telegramUrl,
    expiresAt,
  };
}

/**
 * Dissocie le compte Telegram du marchand
 */
export async function unlinkTelegramAccountAction() {
  const { user } = await getCurrentAccountSecurity();
  const merchants = await getOwnedAccountMerchants(user.id);
  const supabase = createAdminClient();

  const { error } = await supabase
    .from('merchant_telegram_accounts')
    .delete()
    .in('merchant_id', merchants.map(item => item.id));

  if (error) {
    throw new Error("Impossible de dissocier le compte Telegram.");
  }

  const { error: tokenError } = await supabase.from('telegram_link_tokens').delete()
    .in('merchant_id', merchants.map(item => item.id));
  if (tokenError) throw new Error("Impossible d'invalider les anciens liens Telegram.");

  revalidatePath('/dashboard/settings');
  return { success: true };
}

/**
 * Active / désactive les notifications Telegram
 */
export async function toggleTelegramNotificationsAction(enabled: boolean) {
  const { user } = await getCurrentAccountSecurity();
  const merchants = await getOwnedAccountMerchants(user.id);
  const supabase = createAdminClient();

  const { error } = await supabase
    .from('merchant_telegram_accounts')
    .update({ notifications_enabled: enabled })
    .in('merchant_id', merchants.map(item => item.id));

  if (error) {
    throw new Error("Impossible de modifier les préférences Telegram.");
  }

  revalidatePath('/dashboard/settings');
  return { success: true };
}
