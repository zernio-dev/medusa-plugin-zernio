import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { processProductChange } from "../lib/auto-post"

/**
 * inventory-level.created / inventory-level.updated → back-in-stock detection.
 * The event carries the inventory level id; walk level → inventory item →
 * variants → products through the product-variant/inventory-item link.
 */
export default async function zernioInventoryUpdated({
  event,
  container,
}: SubscriberArgs<{ id: string }>) {
  const inventory = container.resolve(Modules.INVENTORY)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)

  const [level] = await inventory.listInventoryLevels({ id: event.data.id }, { take: 1 })
  if (!level?.inventory_item_id) {
    return
  }
  const { data } = await query.graph({
    entity: "inventory_item",
    fields: ["variants.product_id"],
    filters: { id: level.inventory_item_id },
  })
  const productIds = new Set<string>()
  for (const item of data ?? []) {
    for (const v of (item as any)?.variants ?? []) {
      if (v?.product_id) {
        productIds.add(v.product_id)
      }
    }
  }
  for (const productId of productIds) {
    await processProductChange(container as any, productId, "inventory")
  }
}

export const config: SubscriberConfig = {
  event: ["inventory-level.created", "inventory-level.updated"],
}
