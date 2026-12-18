import {readCheckoutSession,sessionResponse} from '@/lib/server/checkout-sessions';
export async function GET(request:Request,{params}:{params:Promise<{widgetId:string}>}){
  try{
    const sessionId=new URL(request.url).searchParams.get('session_id')||'';
    const session=await readCheckoutSession(request,sessionId);
    if(!session?.widget||session.widget.id!==(await params).widgetId)return sessionResponse(request,{error:'WIDGET_UNAVAILABLE'},404);
    return sessionResponse(request,{data:{...session.widget,methods:session.payment_methods}});
  }catch{return sessionResponse(request,{error:'CHECKOUT_UNAVAILABLE'},503);}
}
export async function OPTIONS(request:Request){return sessionResponse(request,{});}
