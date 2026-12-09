import { test } from "node:test"
import assert from "node:assert/strict"
import {
  buildProductUrl,
  formatPrice,
  renderTemplate,
  stripHtml,
  truncate,
} from "../template"

const vars = {
  title: "Linen Shirt",
  price: "$49.00",
  old_price: "$69.00",
  url: "https://shop.example.com/products/linen-shirt",
  description: "Breathable linen.",
  handle: "linen-shirt",
  collection: "Summer",
}

test("renderTemplate substitutes known variables, tolerating spaces", () => {
  assert.equal(
    renderTemplate("{{title}} now {{ price }} (was {{old_price}}) {{url}}", vars),
    "Linen Shirt now $49.00 (was $69.00) https://shop.example.com/products/linen-shirt"
  )
})

test("renderTemplate keeps unknown variables visible", () => {
  assert.equal(renderTemplate("{{title}} {{vendr}}", vars), "Linen Shirt {{vendr}}")
})

test("renderTemplate renders missing optional variables as empty", () => {
  const { old_price: _o, ...rest } = vars
  assert.equal(renderTemplate("A{{old_price}}B", rest), "AB")
})

test("stripHtml turns markup into plain text", () => {
  assert.equal(stripHtml("<p>Soft &amp; light</p><p>Line<br/>two</p>"), "Soft & light\nLine\ntwo")
  assert.equal(stripHtml(null), "")
})

test("truncate cuts on a word boundary", () => {
  assert.equal(truncate("short", 10), "short")
  assert.equal(truncate("the quick brown fox jumps", 15), "the quick brown…")
})

test("formatPrice uses main currency units (Medusa v2)", () => {
  assert.equal(formatPrice(19.99, "usd"), "$19.99")
  assert.equal(formatPrice(10, "eur"), "€10.00")
  assert.equal(formatPrice(null, "usd"), "")
})

test("buildProductUrl fills handle and id", () => {
  assert.equal(
    buildProductUrl("https://s.com/products/{{handle}}?id={{id}}", { id: "prod_1", handle: "a b" }),
    "https://s.com/products/a%20b?id=prod_1"
  )
  assert.equal(buildProductUrl(null, { id: "prod_1" }), "")
})
