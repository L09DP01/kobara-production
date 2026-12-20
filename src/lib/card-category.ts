export const CARD_OPTIONS=['card','apple_pay','google_pay'] as const;
export type CardOption=typeof CARD_OPTIONS[number];
export function authorizedCardOptions(enabled:Record<string,boolean>,allowed?:readonly string[]|null,lockedMethod?:string|null):CardOption[]{
  return CARD_OPTIONS.filter(method=>enabled[method]&&(!allowed||allowed.includes(method))&&(!lockedMethod||lockedMethod===method));
}
export function cardCategoryAvailable(enabled:Record<string,boolean>,wallets:{apple_pay:boolean;google_pay:boolean}){
  return !!(enabled.card||enabled.apple_pay&&wallets.apple_pay||enabled.google_pay&&wallets.google_pay);
}
