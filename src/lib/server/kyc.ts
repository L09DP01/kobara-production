import { createAdminClient } from "@/utils/supabase/admin";
import { activateFreePlanAfterKyc } from "./plans";
import { reviewKycDocument } from "./kyc/openai-document-review";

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

  if (!['pending', 'in_review', 'rejected'].includes(profile.status)) {
    throw new Error('Ce dossier KYC est déjà traité ou suspendu');
  }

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

  // This legacy upload path cannot establish liveness or facial identity.
  // Keep Didit and human verification authoritative; OpenAI only advises on legibility.
  const documentReview = await reviewKycDocument(async () => {
    if (!profile.document_front_url) return [];
    const paths = [profile.document_front_url, profile.document_back_url].filter((path): path is string => Boolean(path));
    const results = await Promise.all(paths.map(path => supabase.storage.from('kyc_documents').download(path)));
    if (results.some(result => !result.data || result.error)) return [];
    return results.map(result => result.data!);
  });
  const livenessScore = 0;
  const faceMatchScore = 0;
  const automatedVerificationAvailable = false;
  riskScore = Math.max(0, riskScore - 40);
  rejectionReason = documentReview.admin_summary;
  const newStatus = 'in_review' as const;

  // Update profile
  const { data: updatedProfile, error: updateError } = await supabase.from('kyc_profiles').update({
    status: newStatus,
    liveness_score: livenessScore,
    face_match_score: faceMatchScore,
    risk_score: riskScore,
    rejection_reason: rejectionReason,
    gemini_review: { ...profile.gemini_review, ...documentReview },
    approved_at: null,
    rejected_at: null
  }).eq('id', profile.id).eq('status', profile.status).select('id').maybeSingle();
  if (updateError || !updatedProfile) throw new Error('Le statut KYC a changé ou la mise à jour a échoué.');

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
    });
  } catch (notifErr) {
    console.error("Failed to notify admin for KYC submission:", notifErr);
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
