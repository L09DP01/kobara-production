export const version = 'sandbox-1'
export const terms = [
  ["Activité déclarée", "Vous devez maintenir une boutique accessible, décrire vos produits et signaler tout changement. Les ventes fictives, les encaissements pour des tiers non déclarés et les conversions de cartes en espèces sont interdits.", "Peut-on encaisser pour un tiers non déclaré ?", false],
  ["Tarif", "Kobara prélève 3,5 % du montant brut plus 0,80 USD par paiement réussi, traitement standard inclus. Pour 100 USD, le montant net est de 95,70 USD. Aucun supplément non convenu ne sera appliqué.", "Pour 100 USD, recevez-vous 95,70 USD ?", true],
  ["Disponibilité", "Un paiement confirmé ne garantit pas un retrait immédiat. Les délais et toute réserve doivent vous être communiqués avant activation. Une vérification peut retarder la disponibilité des fonds.", "Un retrait immédiat est-il garanti ?", false],
  ["Remboursements et litiges", "Publiez votre politique de remboursement. Remboursez sur le moyen initial et conservez les preuves de livraison. En cas de contestation, les fonds concernés peuvent être retenus et des justificatifs demandés. Seuls les frais convenus sont applicables.", "Faut-il conserver les preuves de livraison ?", true],
  ["Suspension et recours", "Une fraude présumée ou une activité interdite peut entraîner la suspension des paiements internationaux. Vous pouvez demander un réexamen au support Kobara. Ces conditions de simulation ne constituent pas un contrat de production.", "Pouvez-vous demander un réexamen ?", true]
]
export function check(ok, message = 'Action non autorisée') {
  if (!ok) throw new Error(message)
}
export function profile(country) {
  check(['US','HT'].includes(country))
  return {country, mode: country === 'HT' ? 'kobara' : null, status:'draft', progress:[], methods:[]}
}
export function step(p, data, now = Date.now()) {
  check(p.status === 'draft' && data.version === version)
  const i = p.progress.length
  check(data.index === i && terms[i])
  if (data.action === 'start') {
    p.started ??= now
    return
  }
  const minimum = Math.ceil(terms[i][1].split(/\s+/).length / 5) * 1000
  check(data.action === 'read' && data.end === true && now - p.started >= minimum, 'Terminez la lecture de cette section.')
  check(data.answer === terms[i][3], 'Réponse incorrecte. Relisez la section.')
  p.progress.push({index:i, started:p.started, completed:now})
  delete p.started
}
export function submit(p,d) {
  check(p.status === 'draft' && p.progress.length === terms.length && d.version === version && d.accept === true)
  check(d.mode === 'kobara' || (p.country === 'US' && d.mode === 'connect'))
  check(new URL(d.shop).protocol === 'https:' && typeof d.activity === 'string' && d.activity.trim().length >= 20, 'Boutique HTTPS et description de 20 caractères requises.')
  Object.assign(p,{mode:d.mode,shop:d.shop,activity:d.activity,accepted:{version,at:Date.now()},status:'pending'})
}
export function approve(p) {
  check(p.mode==='kobara' || (p.country==='US' && p.ready && p.account))
  check(p.status === 'pending' && p.accepted?.version === version)
  p.status='approved'
}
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
