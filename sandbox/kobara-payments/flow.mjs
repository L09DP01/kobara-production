import {check} from '../../src/lib/card-consent.mjs'
export * from '../../src/lib/card-consent.mjs'
export function toggle(p,key) {
  check(p.status==='approved' && ['card','apple_pay','google_pay','paypal'].includes(key))
  p.methods=p.methods.includes(key)?p.methods.filter(k=>k!==key):[...p.methods,key]
}
export function intent(p,order) {
  check(p.status==='approved' && p.methods.some(k=>k!=='paypal') && order.status==='pending')
  check(Number.isSafeInteger(order.amount) && order.amount>=500)
  const params={amount:order.amount,currency:'usd','payment_method_types[]':'card','metadata[kobara_id]':order.id}
  if(p.mode==='connect'){
    check(p.country==='US' && p.ready && p.account)
    params['transfer_data[destination]']=p.account
    params.application_fee_amount=Math.floor((order.amount*35+500)/1000)+80
  }
  return params
}
export function confirm(order,event) {
  const pi=event.data.object
  check(event.livemode===false && event.type==='payment_intent.succeeded' && pi.status==='succeeded' && pi.id===order.intent && !!order.intent && pi.metadata.kobara_id===order.id && pi.currency==='usd' && pi.amount_received===order.amount)
  if(order.status==='succeeded') return false
  order.status='succeeded'
  return true
}
