import 'server-only'
import {requireAdmin} from '@/lib/auth/require-admin'
import {createAdminClient} from '@/utils/supabase/admin'
import {stripeMode} from '@/lib/server/payments/stripe'

export async function pendingCount(){
  const admin=await requireAdmin(['super_admin','operations']).catch(()=>null)
  if(!admin)return null
  const mode=stripeMode()
  if(!mode)return -1
  const {count,error}=await createAdminClient().from('kobara_card_accounts')
    .select('merchant_id',{head:true,count:'exact'}).eq('environment',mode).eq('profile->>status','pending')
  return error?-1:count??0
}
