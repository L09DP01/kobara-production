import { documentReviewEnabled } from './openai';
import { reviewKycDocuments } from './kyc/document-review';
import { createAdminClient } from "@/utils/supabase/admin";
import { activateFreePlanAfterKyc } from "./plans";

export async function createKycProfile(merchantId: string, data: any) {
  const supabase = createAdminClient();
  const { error } = await supabase.from('kyc_profiles').insert({
    merchant_id: merchantId,
    status: 'pending',
    ...data
  });
  if (error) throw new Error("Failed to create KYC profile: " + error.message);
  await createKycAuditLog(merchantId, 'kyc.submitted', data);
}

export async function createKycAuditLog(merchantId: string, eventType: string, payload: any = {}) {
  const supabase = createAdminClient();
  
  // Try to get kyc_profile_id
  const { data: profile } = await supabase
    .from('kyc_profiles')
    .select('id')
    .eq('merchant_id', merchantId)
    .single();

  await supabase.from('kyc_events').insert({
    merchant_id: merchantId,
    kyc_profile_id: profile?.id || null,
    event_type: eventType,
    payload: payload
  });
}

export async function calculateKycRiskScore(merchantId: string) {
  const supabase = createAdminClient();
  
  // 1. Fetch the KYC profile
  const { data: profile, error } = await supabase
    .from('kyc_profiles')
    .select('*')
    .eq('merchant_id', merchantId)
    .single();

  if (error || !profile) throw new Error("KYC profile not found");

  // Basic scoring logic based on user rules
  let riskScore = 100; // start perfect
  let rejectionReason = null;

  if (!profile.document_front_url) {
    riskScore -= 50;
    rejectionReason = "Document manquant";
  }
  if (!profile.selfie_url) {
    riskScore -= 50;
    rejectionReason = "Selfie manquant";
  }

  const livenessScore: number = 0;
  const faceMatchScore: number = 0;
  const automatedVerificationAvailable: boolean = false;

  // Document quality assistance is not biometric or identity verification.
  rejectionReason ??= "Vérification manuelle requise";
  let aiSummary: string | undefined;
  if (documentReviewEnabled() && profile.document_front_url) {
    try {
      const { data: front } = await supabase.storage.from('kyc_documents').download(profile.document_front_url);
      if (front) aiSummary = (await reviewKycDocuments([front]))?.admin_summary;
    } catch {
      console.warn('OpenAI document review unavailable');
    }
  }

  if (!automatedVerificationAvailable || livenessScore < 75) riskScore -= 20;
  if (!automatedVerificationAvailable || faceMatchScore < 80) riskScore -= 20;

  // Decision: Ne jamais rejeter automatiquement, toujours passer en in_review si score insuffisant
  let newStatus: 'approved' | 'in_review' = 'in_review';
  if (automatedVerificationAvailable && riskScore >= 80 && !rejectionReason) {
    newStatus = 'approved';
  } else {
    newStatus = 'in_review';
  }

  // Update profile
  await supabase.from('kyc_profiles').update({
    status: newStatus,
    liveness_score: livenessScore,
    face_match_score: faceMatchScore,
    risk_score: riskScore,
    rejection_reason: rejectionReason,
    approved_at: newStatus === 'approved' ? new Date().toISOString() : null,
    rejected_at: null
  }).eq('id', profile.id);

  await createKycAuditLog(merchantId, `kyc.${newStatus}`, {
    riskScore,
    livenessScore,
    faceMatchScore,
    automatedVerificationAvailable,
  });

  // Récupérer les informations du marchand pour l'email admin
  const { data: merchant } = await supabase
    .from('merchants')
    .select('business_name, email, phone')
    .eq('id', merchantId)
    .single();

  // Notification automatique aux administrateurs par email
  try {
    const { notifyAdminKycSubmission } = await import('@/lib/server/notifications');
    await notifyAdminKycSubmission({
      merchantId,
      businessName: merchant?.business_name,
      merchantEmail: merchant?.email,
      merchantPhone: merchant?.phone,
      documentType: profile.document_type,
      status: newStatus,
      score: riskScore,
      reasons: rejectionReason ? [rejectionReason] : undefined,
      aiSummary,
    });
  } catch (notifErr) {
    console.error("Failed to notify admin for KYC submission:", notifErr);
  }

  // If approved, trigger free plan activation
  if (newStatus === 'approved') {
    await approveMerchantKyc(merchantId);
  }

  return { status: newStatus, riskScore, rejectionReason };
}

export async function approveMerchantKyc(merchantId: string) {
  const supabase = createAdminClient();
  
  // 1. Update merchant
  const { error } = await supabase.from('merchants').update({
    kyc_status: 'approved',
    kyc_verified_at: new Date().toISOString(),
    current_environment: 'live',
  }).eq('id', merchantId);

  if (error) throw new Error("Failed to approve merchant: " + error.message);

  // 2. Activate free plan
  await activateFreePlanAfterKyc(merchantId);
}
