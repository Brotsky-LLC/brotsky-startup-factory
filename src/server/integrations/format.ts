/** Pure formatting shared by the adapters and the Integrations page (no server-only imports). */

/** Stripe's documented zero-decimal and three-decimal currencies; every other currency uses two decimals. */
const ZERO = new Set(['bif', 'clp', 'djf', 'gnf', 'jpy', 'kmf', 'krw', 'mga', 'pyg', 'rwf', 'ugx', 'vnd', 'vuv', 'xaf', 'xof', 'xpf'])
const THREE = new Set(['bhd', 'jod', 'kwd', 'omr', 'tnd'])
export const stripeDecimals = (currency: string) => (ZERO.has(currency.toLowerCase()) ? 0 : THREE.has(currency.toLowerCase()) ? 3 : 2)

/** Stripe minor units → display string in that currency, e.g. 123456 usd → "$1,234.56". */
export function formatMinor(minor: number, currency: string): string {
  const d = stripeDecimals(currency)
  const code = currency.toUpperCase()
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: code, minimumFractionDigits: d, maximumFractionDigits: d }).format(minor / 10 ** d)
  } catch {
    return `${(minor / 10 ** d).toFixed(d)} ${code}`
  }
}
