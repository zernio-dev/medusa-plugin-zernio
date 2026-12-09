/**
 * Caption templating, ported from zernio-shopify (app/lib/auto-post.server.ts).
 *
 * Templates use mustache-style variables. Unknown variables are left as-is so a
 * merchant sees the typo in the preview instead of silently losing text.
 *
 *   {{title}}        product title
 *   {{price}}        formatted lowest variant price ("€19.99")
 *   {{old_price}}    previous price (price-drop trigger only, else empty)
 *   {{url}}          storefront product URL (UTM-tagged when enabled)
 *   {{description}}  plain-text description, first 200 chars
 *   {{handle}}       product handle
 *   {{collection}}   collection title, if any
 *   {{vendor}}       alias kept for Shopify-template compatibility (empty)
 */

export type TemplateVars = {
  title: string
  price: string
  old_price?: string
  url: string
  description: string
  handle: string
  collection?: string
  vendor?: string
}

export const TEMPLATE_VARIABLES: Array<keyof TemplateVars> = [
  "title",
  "price",
  "old_price",
  "url",
  "description",
  "handle",
  "collection",
]

export function renderTemplate(template: string, vars: TemplateVars): string {
  return template
    .replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (match, key: string) => {
      if (!(key in vars) && !TEMPLATE_VARIABLES.includes(key as keyof TemplateVars)) {
        return match
      }
      const value = (vars as Record<string, string | undefined>)[key]
      return value ?? ""
    })
    .replace(/[ \t]+\n/g, "\n")
    .trim()
}

/** Strip HTML tags and collapse whitespace for plain-text captions. */
export function stripHtml(html: string | null | undefined): string {
  if (!html) {
    return ""
  }
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

/** Cut text at a word boundary and add an ellipsis when it was shortened. */
export function truncate(text: string, max: number): string {
  if (text.length <= max) {
    return text
  }
  const cut = text.slice(0, max)
  const lastSpace = cut.lastIndexOf(" ")
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd() + "…"
}

/**
 * Format a Medusa v2 amount. Medusa v2 stores prices in the main currency unit
 * (19.99, not 1999), so no division happens here.
 */
export function formatPrice(
  amount: number | null | undefined,
  currencyCode: string | null | undefined,
  locale = "en-US"
): string {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) {
    return ""
  }
  const code = (currencyCode || "usd").toUpperCase()
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
    }).format(Number(amount))
  } catch {
    return `${Number(amount).toFixed(2)} ${code}`
  }
}

/** Build a storefront product URL from a pattern like "https://shop.com/products/{{handle}}". */
export function buildProductUrl(
  pattern: string | null | undefined,
  product: { handle?: string | null; id: string }
): string {
  if (!pattern) {
    return ""
  }
  return pattern
    .replace(/\{\{\s*handle\s*\}\}/g, encodeURIComponent(product.handle || product.id))
    .replace(/\{\{\s*id\s*\}\}/g, encodeURIComponent(product.id))
}

/**
 * Soft per-platform caption limits used by the composer counter. Zernio does
 * the authoritative validation server-side.
 */
export const PLATFORM_LIMITS: Record<string, number> = {
  twitter: 280,
  x: 280,
  bluesky: 300,
  threads: 500,
  pinterest: 500,
  snapchat: 250,
  googlebusiness: 1500,
  instagram: 2200,
  tiktok: 2200,
  linkedin: 3000,
  telegram: 4096,
  youtube: 5000,
  reddit: 40000,
  facebook: 63206,
}

/**
 * Platforms that reject posts without media. When there is no image we drop
 * them, because Zernio rejects the whole request if one entry fails validation.
 */
export const MEDIA_REQUIRED_PLATFORMS = new Set([
  "instagram",
  "pinterest",
  "tiktok",
  "youtube",
  "snapchat",
])

export const DEFAULT_TEMPLATES: Record<
  "new_product" | "price_drop" | "back_in_stock" | "manual",
  string
> = {
  manual: "{{title}} for {{price}}\n\n{{description}}\n\n{{url}}",
  new_product: "New in: {{title}} 🎉\n\n{{description}}\n\nShop now for {{price}}: {{url}}",
  price_drop: "Price drop! {{title}} is now {{price}} (was {{old_price}}).\n\n{{url}}",
  back_in_stock: "Back in stock: {{title}}. Grab it before it's gone: {{url}}",
}
