import { currencies, formatMinor, type CurrencyTotals } from '@/lib/dashboard-finance';

export function CurrencyTotalsView({ totals }: { totals: CurrencyTotals | null }) {
  if (!totals) return <p role="status" className="mt-2 text-sm text-slate-400">Montants indisponibles</p>;
  return <dl className="mt-2 grid gap-1 text-sm font-semibold text-white">
    {currencies.map(currency => <div key={currency} className="min-w-0 break-words">
      <dt className="sr-only">{currency}</dt><dd>{formatMinor(totals[currency], currency)}</dd>
    </div>)}
  </dl>;
}
