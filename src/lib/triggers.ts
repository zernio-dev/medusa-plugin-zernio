/**
 * Pure trigger-detection helpers used by the subscribers.
 */

export type TriggerType = "manual" | "new_product" | "price_drop" | "back_in_stock"

export const AUTO_TRIGGERS: Exclude<TriggerType, "manual">[] = [
  "new_product",
  "price_drop",
  "back_in_stock",
]

/** Per-trigger dedupe windows (ms), same as the Shopify app. */
export const DEDUPE_WINDOW_MS: Record<TriggerType, number> = {
  manual: 0,
  new_product: 365 * 24 * 60 * 60_000, // once per product, effectively
  price_drop: 60 * 60_000, // 1h: merchants edit prices repeatedly
  back_in_stock: 24 * 60 * 60_000, // 24h: stock yo-yos around zero
}

export type PricePoint = { amount: number; currency_code: string }

/**
 * Lowest price per currency. Variants priced in several currencies each get
 * compared within their own currency only.
 */
export function lowestByCurrency(prices: PricePoint[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const p of prices) {
    const amount = Number(p.amount)
    if (!Number.isFinite(amount) || !p.currency_code) {
      continue
    }
    const code = p.currency_code.toLowerCase()
    if (out[code] === undefined || amount < out[code]) {
      out[code] = amount
    }
  }
  return out
}

/**
 * A price drop is when, in any currency present in both snapshots, the new
 * lowest price is strictly lower than the previous one. Returns the currency
 * with the biggest relative drop, or null.
 */
export function detectPriceDrop(
  previous: Record<string, number> | null | undefined,
  current: Record<string, number>
): { currency_code: string; from: number; to: number } | null {
  if (!previous) {
    return null
  }
  let best: { currency_code: string; from: number; to: number; ratio: number } | null = null
  for (const [code, to] of Object.entries(current)) {
    const from = previous[code]
    if (from === undefined || !(to < from) || from <= 0) {
      continue
    }
    const ratio = (from - to) / from
    if (!best || ratio > best.ratio) {
      best = { currency_code: code, from, to, ratio }
    }
  }
  if (!best) {
    return null
  }
  const { ratio: _ratio, ...rest } = best
  return rest
}

/** 0 → >0 transition. A missing previous snapshot counts as "unknown", not out-of-stock. */
export function detectBackInStock(
  previousAvailable: number | null | undefined,
  currentAvailable: number
): boolean {
  if (previousAvailable === null || previousAvailable === undefined) {
    return false
  }
  return previousAvailable <= 0 && currentAvailable > 0
}
