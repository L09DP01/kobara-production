import {NextRequest} from 'next/server';
import {authenticateApiRequest} from '@/lib/server/auth/api-auth';
import {createAdminClient} from '@/utils/supabase/admin';
export async function GET(request:NextRequest,{params}:{params:Promise<{paymentId:string}>}){
  const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
  try{
    if(!request.headers.get('authorization')?.startsWith('Bearer kbr_sk_'))return json({error:'SECRET_KEY_REQUIRED'},401);
    const auth=await authenticateApiRequest(request,{requiredScope:'payments:read',allowSandbox:true});
    if(auth.error||!auth.merchantId||!auth.environment)return json({error:'UNAUTHORIZED'},401);
    const {paymentId}=await params;
    if(!/^[a-f0-9-]{36}$/.test(paymentId))return json({error:'INVALID_PAYMENT'},400);
    const {data,error}=await createAdminClient().from('payments')
      .select('id,amount,currency,status,environment,merchant_id,kobara_reference,created_at,expires_at,payment_method,metadata')
      .eq('id',paymentId).eq('merchant_id',auth.merchantId).eq('environment',auth.environment).maybeSingle();
    if(error)return json({error:'PAYMENT_READ_UNAVAILABLE'},503);
    if(!data)return json({error:'PAYMENT_NOT_FOUND'},404);
    return json({data});
  }catch{return json({error:'PAYMENT_READ_UNAVAILABLE'},503);}
}
