export async function verifyCheckoutPayment(paymentId:string,signal:AbortSignal,attempts=24,
  request:typeof fetch=fetch,wait:(ms:number)=>Promise<void>=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
  for(let attempt=0;attempt<attempts&&!signal.aborted;attempt++){
    const controller=new AbortController(),abort=()=>controller.abort();
    signal.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(abort,10000);
    try{
      const response=await request('/api/payments/'+encodeURIComponent(paymentId)+'/status',{
        signal:controller.signal,cache:'no-store'});
      if(response.ok){
        const data=await response.json();
        if(signal.aborted)return {status:'pending'};
        if(['succeeded','failed','canceled','expired'].includes(data.status)){
          return {status:String(data.status),redirectUrl:typeof data.redirectUrl==='string'?data.redirectUrl:undefined};
        }
      }
    }catch{if(signal.aborted)return {status:'pending'};}
    finally{clearTimeout(timer);signal.removeEventListener('abort',abort);}
    if(attempt+1<attempts)await wait(2500);
  }
  return {status:'pending'};
}
