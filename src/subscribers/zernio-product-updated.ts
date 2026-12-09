import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { processProductChange } from "../lib/auto-post"

/**
 * product.updated / product-variant.updated → price-drop detection, and
 * "new product" when a draft is published for the first time.
 *
 * Variant price edits (admin price editor, updateProductVariantsWorkflow,
 * upsertVariantPricesWorkflow) emit product-variant.updated with the variant id.
 */
export default async function zernioProductUpdated({
  event,
  container,
}: SubscriberArgs<{ id: string }>) {
  let productId = event.data.id
  if (event.name === "product-variant.updated") {
    const query = container.resolve(ContainerRegistrationKeys.QUERY)
    const { data } = await query.graph({
      entity: "product_variant",
      fields: ["product_id"],
      filters: { id: event.data.id },
    })
    productId = data?.[0]?.product_id
    if (!productId) {
      return
    }
  }
  await processProductChange(container as any, productId, "updated")
}

export const config: SubscriberConfig = {
  event: ["product.updated", "product-variant.updated"],
}
