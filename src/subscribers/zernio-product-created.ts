import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { processProductChange } from "../lib/auto-post"

/** product.created → optional "new product" auto-post. */
export default async function zernioProductCreated({ event, container }: SubscriberArgs<{ id: string }>) {
  await processProductChange(container as any, event.data.id, "created")
}

export const config: SubscriberConfig = {
  event: "product.created",
}
