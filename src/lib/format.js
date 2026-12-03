// Signed numbers on the game screens: "+1,234 €", "−1,234 €" and "0 €".
// Zero never gets a sign (no "+0 €" / "−0 €"); −0 and values that round to
// zero at the shown precision count as zero. Negative values use the real
// minus sign (−), like the costs next to them.
const NBSP = ' '

// signed(1234, '€') → "+1,234 €"; signed(-0.04, '€', 1) → "0.0 €"
// digits: fixed decimals (as toFixed), otherwise toLocaleString()
export function signed(v, unit = '', digits = null) {
  const n = digits == null ? Math.round(v * 1e6) / 1e6 : Number(v.toFixed(digits))
  const abs = Math.abs(n)
  const text = digits == null ? abs.toLocaleString() : abs.toFixed(digits)
  const sign = n > 0 ? '+' : n < 0 ? '−' : ''
  return `${sign}${text}${unit ? NBSP + unit : ''}`
}

// A cost or other outflow given as a positive amount: cost(750, '€') → "−750 €", cost(0, '€') → "0 €"
export const cost = (v, unit = '', digits = null) => signed(-v, unit, digits)
