import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { ZERNIO_MODULE } from "../modules/zernio"
import type ZernioModuleService from "../modules/zernio/service"
import { createSocialPostWorkflow } from "../workflows/create-social-post"
import { redactSecrets } from "../modules/zernio/client"
import { loadSocialProduct } from "./product"
import { DEDUPE_WINDOW_MS, detectBackInStock, detectPriceDrop, type TriggerType } from "./triggers"

type Container = { resolve: <T = any>(key: string) => T }

export type ProductChangeSource = "created" | "updated" | "inventory"

/**
 * Run a function under a per-product lock when the locking module is
 * available, so product.updated and product-variant.updated for the same edit
 * cannot both post.
 */
async function withProductLock<T>(container: Container, productId: string, fn: () => Promise<T>) {
  let locking: any = null
  try {
    locking = container.resolve(Modules.LOCKING)
  } catch {
    locking = null
  }
  if (!locking?.execute) {
    return fn()
  }
  return locking.execute(`zernio:product:${productId}`, fn, { timeout: 30 })
}

async function fire(
  container: Container,
  productId: string,
  trigger: Exclude<TriggerType, "manual">,
  extra: { old_price?: { amount: number; currency_code: string } } = {}
) {
  const zernio = container.resolve<ZernioModuleService>(ZERNIO_MODULE)
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER) as any
  if (await zernio.wasRecentlyPosted(productId, trigger, DEDUPE_WINDOW_MS[trigger])) {
    logger.info(`[zernio] ${trigger} for ${productId} already posted recently, skipping`)
    return
  }
  try {
    const { result } = await createSocialPostWorkflow(container as any).run({
      input: { product_id: productId, trigger_type: trigger, ...extra },
    })
    if (result.skipped) {
      logger.info(`[zernio] ${trigger} for ${productId} skipped: ${result.reason}`)
    } else {
      logger.info(`[zernio] ${trigger} for ${productId} → Zernio post ${result.post_id} (${result.status})`)
    }
  } catch (err: any) {
    const message = redactSecrets(String(err?.message ?? err))
    logger.error(`[zernio] ${trigger} auto-post failed for ${productId}: ${message}`)
    // Keep a visible failed row in the history (excluded from dedupe).
    await zernio
      .createZernioPostLogs({
        product_id: productId,
        trigger_type: trigger,
        status: "failed",
        error_message: message.slice(0, 1000),
      })
      .catch(() => undefined)
  }
}

/**
 * Compare the product to its last snapshot, fire whichever auto-post triggers
 * apply, then store the new snapshot. Called by all subscribers.
 */
export async function processProductChange(
  container: Container,
  productId: string,
  source: ProductChangeSource
): Promise<void> {
  const zernio = container.resolve<ZernioModuleService>(ZERNIO_MODULE)
  if (!zernio.isConfigured()) {
    return
  }
  const query = container.resolve(ContainerRegistrationKeys.QUERY)

  await withProductLock(container, productId, async () => {
    const settings = await zernio.getResolvedSettings()
    const product = await loadSocialProduct(query as any, productId, { withInventory: true })
    if (!product) {
      return
    }
    const snapshot = await zernio.getSnapshot(productId)

    const triggers: Array<() => Promise<void>> = []

    // New product: on creation, or the first time a draft gets published.
    const becamePublished =
      source === "updated" && snapshot?.status && snapshot.status !== "published"
    if (
      settings.auto_new_product &&
      product.status === "published" &&
      (source === "created" || becamePublished)
    ) {
      triggers.push(() => fire(container, productId, "new_product"))
    }

    if (settings.auto_price_drop && source !== "created" && product.status === "published") {
      const drop = detectPriceDrop(
        (snapshot?.lowest_prices as Record<string, number> | null) ?? null,
        product.lowest_prices
      )
      if (drop) {
        triggers.push(() =>
          fire(container, productId, "price_drop", {
            old_price: { amount: drop.from, currency_code: drop.currency_code },
          })
        )
      }
    }

    if (
      settings.auto_back_in_stock &&
      source !== "created" &&
      product.status === "published" &&
      product.available !== null &&
      detectBackInStock(snapshot?.available ?? null, product.available)
    ) {
      triggers.push(() => fire(container, productId, "back_in_stock"))
    }

    // Snapshot first, so a slow post cannot make a concurrent event re-detect.
    await zernio.upsertSnapshot(productId, {
      lowest_prices: product.lowest_prices,
      available: product.available,
      status: product.status,
    })

    for (const run of triggers) {
      await run()
    }
  })
}
