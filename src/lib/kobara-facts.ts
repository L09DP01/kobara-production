// Replace TODO only with values confirmed by the Kobara product team.
export const kobaraFacts = {
  localFee: "TODO",
  cardFee: "TODO",
  moncashMinimum: "TODO",
  natcashMinimum: "TODO",
  statusCheckInterval: "TODO",
  paymentExpiry: "TODO",
  installationFee: "TODO",
  subscription: "TODO",
} as const;

export function fact(value: string): string {
  return value === "TODO" ? "non publié ; consultez votre dashboard ou le support" : value;
}
