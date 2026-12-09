import { lookup } from "node:dns/promises"
import { isIP } from "node:net"
import type { ZernioClient } from "../modules/zernio/client"

/**
 * Social networks fetch media from a public HTTPS URL. Medusa's local file
 * provider serves images from http://localhost:9000/static/..., which no
 * network can reach, so such images are downloaded by this server and
 * re-uploaded to Zernio storage first.
 *
 * Because that download happens server-side, it is locked down (SSRF):
 *  - only the product's own image URLs are ever downloaded (enforced by the
 *    caller), optionally restricted further by the `mediaHosts` option;
 *  - link-local / cloud-metadata / CGNAT / unspecified addresses are refused,
 *    both by literal host and after DNS resolution;
 *  - no redirects, 15s timeout, image content types only, 20 MB cap;
 *  - errors never echo the URL or the upstream status.
 */

const MAX_BYTES = 20 * 1024 * 1024
const TIMEOUT_MS = 15_000

function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "")
  if (
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h === "0.0.0.0" ||
    h === "::1"
  ) {
    return true
  }
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])]
    return (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254) ||
      (a === 100 && b >= 64 && b <= 127)
    )
  }
  return /^(fc|fd|fe8|fe9|fea|feb)/.test(h)
}

/** Addresses that must never be fetched, even for a merchant's own images. */
export function isForbiddenAddress(ip: string): boolean {
  const v = ip.toLowerCase().replace(/^::ffff:/, "")
  const m = v.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])]
    return (
      a === 0 ||
      (a === 169 && b === 254) || // link-local, cloud metadata
      (a === 100 && b >= 64 && b <= 127) || // CGNAT
      a >= 224 // multicast / reserved
    )
  }
  return v === "::" || /^fe[89ab]/.test(v) // unspecified, IPv6 link-local
}

export function isPublicHttpsUrl(raw: string): boolean {
  try {
    const url = new URL(raw)
    return url.protocol === "https:" && !isPrivateHost(url.hostname)
  } catch {
    return false
  }
}

const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
}

export class MediaError extends Error {}

async function assertFetchable(url: URL, allowedHosts?: string[]) {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new MediaError("Unsupported image URL")
  }
  if (allowedHosts?.length && !allowedHosts.map((h) => h.toLowerCase()).includes(url.host.toLowerCase())) {
    throw new MediaError("Image host is not in the plugin's mediaHosts allowlist")
  }
  const host = url.hostname.replace(/^\[|\]$/g, "")
  const addresses = isIP(host) ? [host] : (await lookup(host, { all: true })).map((a) => a.address)
  if (!addresses.length || addresses.some(isForbiddenAddress)) {
    throw new MediaError("Image host resolves to a forbidden address")
  }
}

/**
 * Return a URL social networks can fetch. Public HTTPS URLs pass through
 * untouched (this server never downloads them); anything else is downloaded
 * under the restrictions above and re-uploaded to Zernio storage.
 */
export async function ensurePublicMedia(
  client: ZernioClient,
  raw: string,
  opts: { allowedHosts?: string[] } = {}
): Promise<string> {
  if (isPublicHttpsUrl(raw)) {
    return raw
  }
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new MediaError("Invalid image URL")
  }
  await assertFetchable(url, opts.allowedHosts)

  let res: Response
  try {
    res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS) })
  } catch {
    throw new MediaError("Could not download a product image for upload")
  }
  if (!res.ok) {
    throw new MediaError("Could not download a product image for upload")
  }
  const contentType = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase()
  if (!EXT_BY_TYPE[contentType]) {
    throw new MediaError("Product image is not a JPEG, PNG, WebP or GIF")
  }
  const declared = Number(res.headers.get("content-length") || 0)
  if (declared > MAX_BYTES) {
    throw new MediaError("Product image is larger than 20 MB")
  }

  // Stream with a hard cap instead of trusting content-length.
  const reader = res.body?.getReader()
  if (!reader) {
    throw new MediaError("Could not download a product image for upload")
  }
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }
    total += value.byteLength
    if (total > MAX_BYTES) {
      await reader.cancel()
      throw new MediaError("Product image is larger than 20 MB")
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const c of chunks) {
    bytes.set(c, offset)
    offset += c.byteLength
  }

  const filename = `medusa-${Date.now()}.${EXT_BY_TYPE[contentType]}`
  return client.uploadMedia(bytes.buffer as ArrayBuffer, filename, contentType)
}
