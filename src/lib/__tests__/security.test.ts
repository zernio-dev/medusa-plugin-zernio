import { test } from "node:test"
import assert from "node:assert/strict"
import { ensurePublicMedia, isForbiddenAddress, isPublicHttpsUrl, MediaError } from "../media"
import { redactSecrets, zernioErrorMessage } from "../../modules/zernio/client"

const noClient = {
  uploadMedia: async () => {
    throw new Error("must not upload")
  },
} as any

test("cloud metadata, link-local and CGNAT addresses are forbidden", () => {
  assert.equal(isForbiddenAddress("169.254.169.254"), true)
  assert.equal(isForbiddenAddress("::ffff:169.254.169.254"), true)
  assert.equal(isForbiddenAddress("100.100.100.200"), true)
  assert.equal(isForbiddenAddress("fe80::1"), true)
  assert.equal(isForbiddenAddress("0.0.0.0"), true)
  assert.equal(isForbiddenAddress("127.0.0.1"), false) // local file provider
  assert.equal(isForbiddenAddress("93.184.216.34"), false)
})

test("169.254 and plain http are never treated as public", () => {
  assert.equal(isPublicHttpsUrl("https://169.254.169.254/latest/meta-data"), false)
  assert.equal(isPublicHttpsUrl("http://example.com/a.png"), false)
})

test("ensurePublicMedia refuses metadata endpoints without fetching", async () => {
  await assert.rejects(
    ensurePublicMedia(noClient, "http://169.254.169.254/latest/meta-data/iam/"),
    (e: unknown) => e instanceof MediaError && !String((e as Error).message).includes("169.254")
  )
})

test("ensurePublicMedia enforces the mediaHosts allowlist", async () => {
  await assert.rejects(
    ensurePublicMedia(noClient, "http://127.0.0.1:9000/static/a.png", { allowedHosts: ["localhost:9000"] }),
    MediaError
  )
})

test("public https URLs pass through untouched", async () => {
  assert.equal(await ensurePublicMedia(noClient, "https://cdn.example.com/a.png"), "https://cdn.example.com/a.png")
})

test("redactSecrets strips API keys from error text", () => {
  assert.equal(redactSecrets("bad key sk_abcdef0123456789abcdef"), "bad key sk_[redacted]")
  assert.equal(
    zernioErrorMessage({ message: "Invalid key sk_1234567890abcdef", statusCode: 401 }),
    "Invalid key sk_[redacted] (HTTP 401)"
  )
})
