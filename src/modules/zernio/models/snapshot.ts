import { model } from "@medusajs/framework/utils"

/**
 * Last-seen state per product, so price-drop and back-in-stock can be detected
 * from Medusa's "updated" events (which carry only ids, not the old values).
 */
const ZernioProductSnapshot = model
  .define("zernio_product_snapshot", {
    id: model.id({ prefix: "zrnsnap" }).primaryKey(),
    product_id: model.text().unique(),
    /** { usd: 19.99, eur: 18.5 } lowest variant price per currency */
    lowest_prices: model.json().nullable(),
    /** Sum of sellable stock across variants and locations */
    available: model.number().nullable(),
    /** Product status when last seen (draft → published counts as "new") */
    status: model.text().nullable(),
  })

export default ZernioProductSnapshot
