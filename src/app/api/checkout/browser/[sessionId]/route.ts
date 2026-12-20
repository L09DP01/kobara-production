import {readCheckoutSession,sessionResponse} from '@/lib/server/checkout-sessions';
import {POST as stripePayment} from '@/app/api/payments/stripe/route';

export async function POST(request:Request,{params}:{params:Promise<{sessionId:string}>}){
  try{
    const session=await readCheckoutSession(request,(await params).sessionId,true);
    if(!session)return sessionResponse(request,{error:'SESSION_UNAVAILABLE'},404);
    const body=await request.json();
    if(body.action==='status')return sessionResponse(request,{data:session});
    const groupQuote=body.action==='quote'&&body.method==='card_group'&&session.payment_methods.some(method=>['card','apple_pay','google_pay'].includes(method));
    if(!['quote','confirm'].includes(body.action)||(!groupQuote&&(!['card','apple_pay','google_pay'].includes(body.method)||
      !session.payment_methods.includes(body.method)))||session.status!=='pending'){
      return sessionResponse(request,{error:'PAYMENT_METHOD_UNAVAILABLE'},409);
    }
    const response=await stripePayment(new Request(new URL('/api/payments/stripe',request.url),{
      method:'POST',headers:{'Content-Type':'application/json','Origin':new URL(request.url).origin,
        'cf-connecting-ip':request.headers.get('cf-connecting-ip')||''},
      body:JSON.stringify({paymentId:session.payment_id,method:body.method,quote:body.action==='quote',expected:body.expected})
    }));
    if(body.action==='quote'&&response.ok){
      const quote=await response.json();
      const methods=quote.methods.filter((method:string)=>session.payment_methods.some(allowed=>allowed===method));
      if(!methods.length)return sessionResponse(request,{error:'PAYMENT_METHOD_UNAVAILABLE'},409);
      return sessionResponse(request,{...quote,methods});
    }
    return response;
  }catch{return sessionResponse(request,{error:'CHECKOUT_UNAVAILABLE'},503);}
}
