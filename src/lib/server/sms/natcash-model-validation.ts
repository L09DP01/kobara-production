// The fallback is allowed to interpret formatting, not invent settlement data.
export function hasVerifiedNatcashFields(message: string, parsed: { amount: number | null; currency: string | null; referenceCode: string | null; transCode: string }): boolean {
  if (parsed.amount === null || !Number.isFinite(parsed.amount) || parsed.amount <= 0 || parsed.currency?.toUpperCase() !== 'HTG') return false;
  if (!parsed.referenceCode || !/^[A-Z0-9]{8}$/i.test(parsed.referenceCode) || !/^\d+$/.test(parsed.transCode)) return false;
  const normalized = message.normalize('NFC');
  // Accept accent/encoding variants, comma-grouped amounts and line breaks, but
  // require the amount/reference/transaction code in their actual labelled fields.
  const amount = normalized.match(/Vous\s+avez\s+re[^\s]*u\s+([\d,.\s]+)\s*HTG\b/i)?.[1];
  const reference = normalized.match(/contenu\s*:\s*([A-Z0-9]{8})\b/i)?.[1];
  const transCode = normalized.match(/TransCode\s*:\s*(\d+)\b/i)?.[1];
  if (!amount || !reference || !transCode) return false;
  return Number(amount.replace(/[,\s]/g, '')) === parsed.amount && reference.toUpperCase() === parsed.referenceCode.toUpperCase() && transCode === parsed.transCode;
}
