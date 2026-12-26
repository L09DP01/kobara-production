import {readCheckoutSession,sessionResponse} from '@/lib/server/checkout-sessions';
export async function POST(request:Request,{params}:{params:Promise<{sessionId:string}>}){
  try{
    const session=await readCheckoutSession(request,(await params).sessionId);
    if(!session)return sessionResponse(request,{error:'SESSION_UNAVAILABLE'},404);
    const {method}=await request.json();
    const cardCategory=method==='card'&&session.payment_methods.some(method=>['card','apple_pay','google_pay'].includes(method));
    if(session.status!=='pending'||!cardCategory&&!session.payment_methods.includes(method))return sessionResponse(request,{error:'PAYMENT_METHOD_UNAVAILABLE'},409);
    const modal=['card','apple_pay','google_pay'].includes(method);
    if(method==='paypal'){
      const {createPayPalOrderForPayment}=await import('@/lib/server/payments/paypal-checkout');
      const order=await createPayPalOrderForPayment(session.payment_id,'paypal');
      return sessionResponse(request,{data:{type:'redirect',url:order.checkoutUrl,payment_id:session.payment_id}});
    }
    const url=new URL(modal?'/api/checkout/modal/'+session.id:'/checkout/'+session.payment_id,modal?'https://kobara.app':'https://pay.kobara.app');
    if(!modal)url.searchParams.set('method',method);
    return sessionResponse(request,{data:{type:modal?'modal':'redirect',url:url.href,payment_id:session.payment_id}});
  }catch{return sessionResponse(request,{error:'CHECKOUT_UNAVAILABLE'},503);}
}
export async function OPTIONS(request:Request){return sessionResponse(request,{});}
