/**
 * UTM tagging, ported from zernio-shopify (app/lib/utm.server.ts).
 *
 * Only URLs that point at the merchant's storefront host are decorated, and
 * utm_* values the merchant already wrote are never overwritten.
 */

export type UtmOptions = {
  /** Storefront host(s) to decorate, e.g. ["shop.example.com"]. */
  hosts: string[]
  /** Becomes utm_campaign (e.g. "new_product", "price_drop"). */
  campaign?: string
  /** Becomes utm_content (e.g. the product handle). */
  content?: string
  source?: string
  medium?: string
}

export function hostOf(url: string | null | undefined): string | null {
  if (!url) {
    return null
  }
  try {
    return new URL(url.replace(/\{\{[^}]+\}\}/g, "x")).host
  } catch {
    return null
  }
}

export function injectUtm(text: string, opts: UtmOptions): string {
  if (!text || opts.hosts.length === 0) {
    return text
  }
  const hosts = opts.hosts.map((h) => h.toLowerCase())
  const urlPattern = /https?:\/\/[^\s)\]]+/g

  return text.replace(urlPattern, (raw) => {
    // Keep trailing punctuation out of the URL ("...see https://x.com/p.")
    const trailing = raw.match(/[.,!?;:]+$/)?.[0] ?? ""
    const candidate = trailing ? raw.slice(0, -trailing.length) : raw
    try {
      const url = new URL(candidate)
      if (!hosts.includes(url.host.toLowerCase())) {
        return raw
      }
      const params = url.searchParams
      if (!params.has("utm_source")) {
        params.set("utm_source", opts.source || "zernio")
      }
      if (!params.has("utm_medium")) {
        params.set("utm_medium", opts.medium || "social")
      }
      if (opts.campaign && !params.has("utm_campaign")) {
        params.set("utm_campaign", opts.campaign)
      }
      if (opts.content && !params.has("utm_content")) {
        params.set("utm_content", opts.content)
      }
      url.search = params.toString()
      return url.toString() + trailing
    } catch {
      return raw
    }
  })
}
