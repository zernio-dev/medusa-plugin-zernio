import { test } from "node:test"
import assert from "node:assert/strict"
import { detectBackInStock, detectPriceDrop, lowestByCurrency } from "../triggers"
import { normalizeProduct, pickDisplayPrice } from "../product"
import { isPublicHttpsUrl } from "../media"

test("lowestByCurrency groups per currency", () => {
  assert.deepEqual(
    lowestByCurrency([
      { amount: 20, currency_code: "usd" },
      { amount: 15, currency_code: "USD" },
      { amount: 18, currency_code: "eur" },
    ]),
    { usd: 15, eur: 18 }
  )
})

test("detectPriceDrop needs a previous snapshot and a strictly lower price", () => {
  assert.equal(detectPriceDrop(null, { usd: 10 }), null)
  assert.equal(detectPriceDrop({ usd: 10 }, { usd: 10 }), null)
  assert.equal(detectPriceDrop({ usd: 10 }, { usd: 12 }), null)
  assert.deepEqual(detectPriceDrop({ usd: 10, eur: 10 }, { usd: 9, eur: 5 }), {
    currency_code: "eur",
    from: 10,
    to: 5,
  })
  // a new currency alone is not a drop
  assert.equal(detectPriceDrop({ usd: 10 }, { usd: 10, eur: 1 }), null)
})

test("detectBackInStock is a 0 → >0 transition with a known previous value", () => {
  assert.equal(detectBackInStock(null, 5), false)
  assert.equal(detectBackInStock(0, 5), true)
  assert.equal(detectBackInStock(-1, 1), true)
  assert.equal(detectBackInStock(3, 5), false)
  assert.equal(detectBackInStock(0, 0), false)
})

test("normalizeProduct computes base prices and availability", () => {
  const p = normalizeProduct({
    id: "prod_1",
    title: "Tee",
    handle: "tee",
    status: "published",
    thumbnail: "https://cdn/x.jpg",
    images: [{ url: "https://cdn/y.jpg", rank: 1 }, { url: "https://cdn/x.jpg", rank: 0 }],
    variants: [
      {
        manage_inventory: true,
        prices: [
          { amount: 20, currency_code: "usd" },
          { amount: 5, currency_code: "usd", price_list_id: "plist_1" },
          { amount: 4, currency_code: "usd", min_quantity: 10 },
        ],
        inventory_items: [
          {
            required_quantity: 2,
            inventory: { location_levels: [{ stocked_quantity: 7, reserved_quantity: 2 }] },
          },
        ],
      },
      { manage_inventory: false, prices: [{ amount: 25, currency_code: "usd" }] },
    ],
  })
  assert.deepEqual(p.lowest_prices, { usd: 20 })
  assert.equal(p.available, 2) // floor((7-2)/2)
  assert.deepEqual(p.images, ["https://cdn/x.jpg", "https://cdn/y.jpg"])
})

test("normalizeProduct reports null availability when nothing manages inventory", () => {
  const p = normalizeProduct({ id: "p", variants: [{ manage_inventory: false, prices: [] }] })
  assert.equal(p.available, null)
})

test("pickDisplayPrice prefers the store currency", () => {
  assert.deepEqual(pickDisplayPrice({ usd: 10, eur: 9 }, "EUR"), { amount: 9, currency_code: "eur" })
  assert.deepEqual(pickDisplayPrice({ usd: 10, eur: 9 }, "gbp"), { amount: 9, currency_code: "eur" })
  assert.equal(pickDisplayPrice({}, "usd"), null)
})

test("isPublicHttpsUrl rejects local and private hosts", () => {
  assert.equal(isPublicHttpsUrl("https://cdn.example.com/a.jpg"), true)
  assert.equal(isPublicHttpsUrl("http://cdn.example.com/a.jpg"), false)
  assert.equal(isPublicHttpsUrl("https://localhost:9000/static/a.jpg"), false)
  assert.equal(isPublicHttpsUrl("https://192.168.1.4/a.jpg"), false)
})
