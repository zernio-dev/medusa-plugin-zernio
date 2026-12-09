import { model } from "@medusajs/framework/utils"

/**
 * A caption template. `manual` templates are presets in the product composer;
 * the other trigger types drive auto-posting and must name explicit accounts.
 */
const ZernioTemplate = model.define("zernio_template", {
  id: model.id({ prefix: "zrntpl" }).primaryKey(),
  name: model.text(),
  trigger_type: model
    .enum(["manual", "new_product", "price_drop", "back_in_stock"])
    .default("manual"),
  content: model.text(),
  account_ids: model.json().nullable(),
  is_active: model.boolean().default(true),
  /** How auto-posts from this template are sent: publish, schedule or draft. */
  post_mode: model.enum(["publish", "schedule", "draft"]).default("draft"),
  /** Minutes after the event (post_mode=schedule). */
  delay_minutes: model.number().nullable(),
  /** "HH:mm" next occurrence in the store timezone (post_mode=schedule). */
  publish_time: model.text().nullable(),
})

export default ZernioTemplate
