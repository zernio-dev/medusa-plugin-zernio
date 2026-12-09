import { model } from "@medusajs/framework/utils"

/**
 * Local record of every post the plugin created. Zernio is the source of truth
 * for status; this row lets the admin find posts per product and powers dedupe.
 */
const ZernioPostLog = model
  .define("zernio_post_log", {
    id: model.id({ prefix: "zrnlog" }).primaryKey(),
    product_id: model.text(),
    product_title: model.text().nullable(),
    zernio_post_id: model.text().nullable(),
    trigger_type: model
      .enum(["manual", "new_product", "price_drop", "back_in_stock"])
      .default("manual"),
    status: model.text().default("pending"),
    platforms: model.json().nullable(),
    scheduled_for: model.dateTime().nullable(),
    error_message: model.text().nullable(),
  })
  .indexes([
    { on: ["product_id"] },
    { on: ["product_id", "trigger_type"] },
    { on: ["zernio_post_id"] },
  ])

export default ZernioPostLog
