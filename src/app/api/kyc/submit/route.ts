import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { auth } from "@/auth";
import { cookies } from 'next/headers';
import { resolveMerchantContext, MERCHANT_CONTEXT_COOKIE } from '@/lib/server/merchant-context';
import { reviewKycDocument } from "@/lib/server/kyc/openai-document-review";
import { decideKycStatus, KycSignals } from "@/lib/server/kyc/decision-engine";
import { activateFreePlanAfterKyc } from "@/lib/server/plans";
import { createNotification } from "@/lib/server/notifications";

import { uploadLimiter, getClientIp } from "@/lib/server/security/rate-limit";

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request.headers);
    const { success, reset } = await uploadLimiter.limit(`kyc_submit:${ip}`);
    if (!success) {
      const retryAfter = Math.max(1, Math.ceil((reset - Date.now()) / 1000));
      return NextResponse.json(
        { error: "Trop de soumissions KYC. Veuillez patienter avant de réessayer." },
        { 
          status: 429, 
          headers: { 
            'Retry-After': retryAfter.toString(),
            'X-RateLimit-Reset': reset.toString() 
          } 
        }
      );
    }

    const session = await auth() as any;
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createAdminClient();
    const { merchant } = await resolveMerchantContext(session.user.id, (await cookies()).get(MERCHANT_CONTEXT_COOKIE)?.value, true);
    if (!merchant) return NextResponse.json({ error: "Marchand introuvable" }, { status: 404 });
    if (merchant.identity_owner_merchant_id) return NextResponse.json({ error: 'La validation de cette activité nécessite une revue de conformité.' }, { status: 409 });
    const merchantId = merchant.id;

    const { data: profile } = await supabase.from('kyc_profiles').select('*').eq('merchant_id', merchantId).single();
    if (!profile) {
      return NextResponse.json({ error: "Profil KYC incomplet" }, { status: 400 });
    }

    if (!['pending', 'in_review', 'rejected'].includes(profile.status)) {
      return NextResponse.json({ error: 'Ce dossier est déjà traité ou suspendu. Contactez le support.' }, { status: 409 });
    }

    // Keep the historical DB field for compatibility with the Didit integration.
    // The OpenAI review is advisory and never substitutes for identity verification.
    const missingDocs = !profile.document_front_url || !profile.selfie_url || (!profile.document_back_url && profile.document_type === 'national_id');
    const documentReview = await reviewKycDocument(async () => {
      if (missingDocs) return [];
      const paths = [profile.document_front_url, profile.document_back_url].filter((path): path is string => Boolean(path));
      const results = await Promise.all(paths.map(path => supabase.storage.from('kyc_documents').download(path)));
      if (results.some(result => !result.data || result.error)) return [];
      return results.map(result => result.data!);
    });
    const aiReview = { ...profile.gemini_review, ...documentReview };

    // Call Decision Engine
    const signals: KycSignals = {
      email_verified: !!merchant.email,
      phone_verified: !!merchant.phone,
      document_type: profile.document_type || 'unknown',
      document_required_sides_present: !missingDocs,
      document_quality_score: 0, // Unverified by a trusted identity provider
      document_expired: false,
      ocr_score: 0,
      name_match_score: 0,
      selfie_present: !!profile.selfie_url,
      face_detected: false,
      face_match_score: 0, // Never infer biometric matching from an LLM
      liveness_score: profile.liveness_score || 0,
      duplicate_document: false,
      duplicate_phone: false,
      duplicate_selfie: false,
      risk_score: 0,
      gemini_review: aiReview
    };

    const decision = decideKycStatus(signals);

    // Prepare update
    const updatePayload: any = {
      status: decision.status,
      gemini_review: aiReview,
      backend_decision: decision,
      risk_score: decision.score,
      rejection_reason: decision.reasons.join(' | ')
    };

    if (decision.status === 'approved') updatePayload.approved_at = new Date().toISOString();
    else if (decision.status === 'rejected') updatePayload.rejected_at = new Date().toISOString();

    // 1. Update KYC Profile
    const { data: updatedProfile, error: profileUpdateError } = await supabase.from('kyc_profiles').update(updatePayload).eq('id', profile.id).eq('status', profile.status).select('id').maybeSingle();
    
    if (profileUpdateError) {
      console.error("KYC Profile Update Error:", profileUpdateError);
      throw new Error("Failed to update KYC profile: " + profileUpdateError.message);
    }

    if (!updatedProfile) return NextResponse.json({ error: 'Le statut KYC a changé. Actualisez votre dossier.' }, { status: 409 });

    // 2. Update Merchant Status
    await supabase.from('merchants').update({
      kyc_status: decision.status,
      ...(decision.status === 'approved'
        ? { kyc_verified_at: new Date().toISOString(), current_environment: 'live' }
        : {})
    }).eq('id', merchantId);

    // 3. Post-Decision Actions & Notifications
    if (decision.status === 'approved') {
      try {
         await activateFreePlanAfterKyc(merchantId);
      } catch (e) {
         console.error("Erreur activation plan gratuit:", e);
      }
      await createNotification(merchantId, 'kyc_success', 'Vérification validée', 'Votre identité a été confirmée avec succès.', merchant.email);
    } else {
      // Mode manuel automatique (in_review)
      await createNotification(merchantId, 'kyc_review', 'Vérification en cours', 'Votre dossier a été bien reçu et est en cours d\'examen par notre équipe.', merchant.email);
    }

    // 4. Notification Email aux Administrateurs
    try {
      const { notifyAdminKycSubmission } = await import("@/lib/server/notifications");
      await notifyAdminKycSubmission({
        merchantId,
        businessName: merchant.business_name || merchant.email,
        merchantEmail: merchant.email,
        merchantPhone: merchant.phone,
        documentType: profile.document_type,
        status: decision.status as 'approved' | 'in_review',
        score: decision.score,
        reasons: decision.reasons,
        geminiSummary: documentReview.admin_summary,
      });
    } catch (adminMailErr) {
      console.error("Failed to send admin KYC notification:", adminMailErr);
    }

    // Audit Log
    await supabase.from('kyc_events').insert({
      merchant_id: merchantId,
      kyc_profile_id: profile.id,
      event_type: `kyc.${decision.status}`,
      payload: { decision, signals }
    });

    return NextResponse.json({ success: true, status: decision.status, reasons: decision.reasons });

  } catch (error) {
    console.error("Submit KYC error:", error);
    return NextResponse.json({ error: "Erreur interne" }, { status: 500 });
  }
}
