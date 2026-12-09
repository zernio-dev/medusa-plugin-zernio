import { lowestByCurrency, type PricePoint } from "./triggers"

/**
 * Product data the plugin needs, loaded through Medusa's Query (works across
 * the product, pricing and inventory modules via their module links).
 */
export type SocialProduct = {
  id: string
  title: string
  handle: string | null
  status: string
  description: string
  thumbnail: string | null
  images: string[]
  collection: string | null
  /** Lowest base price (no price list, no quantity tiers) per currency code. */
  lowest_prices: Record<string, number>
  /**
   * Sellable units across inventory-managed variants (stocked - reserved),
   * or null when no variant manages inventory (always purchasable).
   */
  available: number | null
}

export const PRODUCT_FIELDS = [
  "id",
  "title",
  "handle",
  "status",
  "description",
  "thumbnail",
  "images.url",
  "images.rank",
  "collection.title",
  "variants.id",
  "variants.manage_inventory",
  "variants.prices.amount",
  "variants.prices.currency_code",
  "variants.prices.price_list_id",
  "variants.prices.min_quantity",
]

export const PRODUCT_INVENTORY_FIELDS = [
  "variants.inventory_items.required_quantity",
  "variants.inventory_items.inventory.location_levels.stocked_quantity",
  "variants.inventory_items.inventory.location_levels.reserved_quantity",
]

type Query = {
  graph: (config: any) => Promise<{ data: any[] }>
}

/** Available units for one variant: min over its inventory items of floor(avail / required). */
function variantAvailable(variant: any): number {
  const items: any[] = variant?.inventory_items ?? []
  if (!items.length) {
    return 0
  }
  let min = Infinity
  for (const link of items) {
    const required = Math.max(1, Number(link?.required_quantity ?? 1))
    const levels: any[] = link?.inventory?.location_levels ?? []
    const available = levels.reduce(
      (sum, l) => sum + Number(l?.stocked_quantity ?? 0) - Number(l?.reserved_quantity ?? 0),
      0
    )
    min = Math.min(min, Math.floor(available / required))
  }
  return Number.isFinite(min) ? Math.max(0, min) : 0
}

export function normalizeProduct(raw: any): SocialProduct {
  const variants: any[] = raw?.variants ?? []

  const prices: PricePoint[] = []
  for (const v of variants) {
    for (const p of v?.prices ?? []) {
      if (p?.price_list_id) {
        continue
      }
      if (p?.min_quantity && Number(p.min_quantity) > 1) {
        continue
      }
      prices.push({ amount: Number(p.amount), currency_code: p.currency_code })
    }
  }

  const managed = variants.filter((v) => v?.manage_inventory)
  const available = managed.length
    ? managed.reduce((sum, v) => sum + variantAvailable(v), 0)
    : null

  const images = [...(raw?.images ?? [])]
    .sort((a: any, b: any) => Number(a?.rank ?? 0) - Number(b?.rank ?? 0))
    .map((i: any) => i?.url)
    .filter(Boolean)
  if (raw?.thumbnail && !images.includes(raw.thumbnail)) {
    images.unshift(raw.thumbnail)
  }

  return {
    id: raw.id,
    title: raw.title ?? "",
    handle: raw.handle ?? null,
    status: raw.status ?? "draft",
    description: raw.description ?? "",
    thumbnail: raw.thumbnail ?? images[0] ?? null,
    images,
    collection: raw?.collection?.title ?? null,
    lowest_prices: lowestByCurrency(prices),
    available,
  }
}

export async function loadSocialProduct(
  query: Query,
  productId: string,
  opts: { withInventory?: boolean } = {}
): Promise<SocialProduct | null> {
  const fields = opts.withInventory
    ? [...PRODUCT_FIELDS, ...PRODUCT_INVENTORY_FIELDS]
    : PRODUCT_FIELDS
  const { data } = await query.graph({
    entity: "product",
    fields,
    filters: { id: productId },
  })
  return data?.[0] ? normalizeProduct(data[0]) : null
}

/**
 * Pick the price to show in a caption: the preferred currency when present,
 * else the first currency alphabetically (deterministic).
 */
export function pickDisplayPrice(
  lowest: Record<string, number>,
  preferredCurrency?: string | null
): { amount: number; currency_code: string } | null {
  const codes = Object.keys(lowest)
  if (!codes.length) {
    return null
  }
  const pref = preferredCurrency?.toLowerCase()
  const code = pref && lowest[pref] !== undefined ? pref : codes.sort()[0]
  return { amount: lowest[code], currency_code: code }
}
