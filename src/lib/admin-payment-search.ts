const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function paymentReferenceSearch(value: unknown) {
  const input = typeof value === 'string' ? value.trim() : '';
  const invalid = input.length > 255 || (input !== '' && !/^[A-Za-z0-9_-]+$/.test(input));
  if (invalid) return { input, invalid: true, filter: '' };
  if (!input) return { input, invalid: false, filter: '' };

  // Only interpolate validated reference characters into PostgREST's OR syntax.
  const pattern = input.replace(/_/g, '\\_');
  const filters = [
    `kobara_reference.ilike.%${pattern}%`,
    `bazik_order_id.eq.${input}`,
    `bazik_transaction_id.eq.${input}`,
    `paypal_order_id.eq.${input}`,
    `paypal_capture_id.eq.${input}`,
    `stripe_intent_id.eq.${input}`,
    `metadata->>provider_transaction_id.eq.${input}`,
    `metadata->>reference_code.eq.${input}`,
  ];
  if (UUID.test(input)) filters.push(`id.eq.${input}`);
  return { input, invalid: false, filter: filters.join(',') };
}
