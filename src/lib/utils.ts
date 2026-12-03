import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const usd = (n: number | null | undefined, opts: { compact?: boolean; cents?: boolean } = {}) => {
  if (n === null || n === undefined) return '—'
  if (opts.compact && Math.abs(n) >= 10000) return '$' + (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k'
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: opts.cents ? 2 : 0, maximumFractionDigits: opts.cents ? 2 : 0 })
}
export const num = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n.toLocaleString('en-US'))
export const pct = (n: number | null | undefined, digits = 0) => (n === null || n === undefined ? '—' : `${n.toFixed(digits)}%`)
export const uid = (p = 'id') => `${p}-${Math.random().toString(36).slice(2, 8)}`
export const clockTime = (d = new Date()) => d.toLocaleTimeString('en-US', { hour12: false })
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
