import { model } from "@medusajs/framework/utils"

/**
 * Store-wide settings edited from Settings → Zernio. A single row (id "default").
 * The API key itself is never stored here; it comes from plugin options / env.
 */
const ZernioSettings = model.define("zernio_settings", {
  id: model.id({ prefix: "zrnset" }).primaryKey(),
  default_profile_id: model.text().nullable(),
  default_account_ids: model.json().nullable(),
  timezone: model.text().default("UTC"),
  storefront_url: model.text().nullable(),
  utm_enabled: model.boolean().default(true),
  auto_new_product: model.boolean().default(false),
  auto_price_drop: model.boolean().default(false),
  auto_back_in_stock: model.boolean().default(false),
})

export default ZernioSettings
