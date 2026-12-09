import { test } from "node:test"
import assert from "node:assert/strict"
import { hostOf, injectUtm } from "../utm"

test("injectUtm decorates storefront links only", () => {
  const out = injectUtm("Buy https://shop.com/products/a and see https://other.com/x", {
    hosts: ["shop.com"],
    campaign: "new_product",
    content: "a",
  })
  assert.equal(
    out,
    "Buy https://shop.com/products/a?utm_source=zernio&utm_medium=social&utm_campaign=new_product&utm_content=a and see https://other.com/x"
  )
})

test("injectUtm never overwrites merchant utm params and keeps punctuation", () => {
  const out = injectUtm("Go: https://shop.com/p?utm_source=ig.", { hosts: ["shop.com"] })
  assert.equal(out, "Go: https://shop.com/p?utm_source=ig&utm_medium=social.")
})

test("injectUtm is idempotent", () => {
  const once = injectUtm("https://shop.com/p", { hosts: ["shop.com"], campaign: "manual" })
  assert.equal(injectUtm(once, { hosts: ["shop.com"], campaign: "manual" }), once)
})

test("hostOf handles url patterns with variables", () => {
  assert.equal(hostOf("https://shop.com/products/{{handle}}"), "shop.com")
  assert.equal(hostOf("not a url"), null)
})
