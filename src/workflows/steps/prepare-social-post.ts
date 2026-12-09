import { createStep, StepResponse } from "@medusajs/framework/workflows-sdk"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { ZERNIO_MODULE } from "../../modules/zernio"
import type ZernioModuleService from "../../modules/zernio/service"
import type { CreatePostBody } from "../../modules/zernio/client"
import {
  buildProductUrl,
  DEFAULT_TEMPLATES,
  formatPrice,
  MEDIA_REQUIRED_PLATFORMS,
  renderTemplate,
  stripHtml,
  truncate,
} from "../../lib/template"
import { hostOf, injectUtm } from "../../lib/utm"
import { computeScheduledFor } from "../../lib/schedule"
import { loadSocialProduct, pickDisplayPrice, type SocialProduct } from "../../lib/product"
import type { TriggerType } from "../../lib/triggers"
import { ensurePublicMedia, isPublicHttpsUrl, MediaError } from "../../lib/media"

export type PostMode = "publish" | "schedule" | "draft"

export type CreateSocialPostInput = {
  product_id: string
  trigger_type: TriggerType
  /** Template to render. Auto triggers fall back to the active template for the trigger. */
  template_id?: string
  /** Final caption from the composer. When set, no template is rendered. */
  content?: string
  /** Zernio account ids. Falls back to the template's accounts. */
  account_ids?: string[]
  /** Per-account caption overrides keyed by account id. */
  custom_content?: Record<string, string>
  mode?: PostMode
  /** ISO time for mode=schedule. */
  scheduled_for?: string
  /** Image URLs to attach. Defaults to the product thumbnail. */
  media_urls?: string[]
  /** Previous price for price-drop captions. */
  old_price?: { amount: number; currency_code: string }
}

export type PreparedSocialPost =
  | { skip: true; reason: string; product_id: string; trigger_type: TriggerType }
  | {
      skip: false
      product_id: string
      product_title: string
      trigger_type: TriggerType
      body: CreatePostBody
      platforms: string[]
      status: "draft" | "scheduled" | "publishing"
      scheduled_for: string | null
      idempotency_key?: string
    }

/** Variables for a product, shared by the workflow and the preview route. */
export function buildTemplateVars(
  product: SocialProduct,
  opts: {
    storefrontUrl?: string | null
    currency?: string | null
    oldPrice?: { amount: number; currency_code: string }
  }
) {
  const price = pickDisplayPrice(product.lowest_prices, opts.oldPrice?.currency_code ?? opts.currency)
  return {
    title: product.title,
    price: price ? formatPrice(price.amount, price.currency_code) : "",
    old_price: opts.oldPrice ? formatPrice(opts.oldPrice.amount, opts.oldPrice.currency_code) : "",
    url: buildProductUrl(opts.storefrontUrl, product),
    description: truncate(stripHtml(product.description), 200),
    handle: product.handle ?? "",
    collection: product.collection ?? "",
  }
}

export function applyUtm(
  text: string,
  settings: { utm_enabled: boolean; storefront_url: string | null },
  campaign: string,
  content?: string | null
): string {
  const host = hostOf(settings.storefront_url)
  if (!settings.utm_enabled || !host) {
    return text
  }
  return injectUtm(text, { hosts: [host], campaign, content: content ?? undefined })
}

export async function getDefaultCurrency(query: any): Promise<string | null> {
  try {
    const { data } = await query.graph({
      entity: "store",
      fields: ["supported_currencies.currency_code", "supported_currencies.is_default"],
    })
    const currencies: any[] = data?.[0]?.supported_currencies ?? []
    return (currencies.find((c) => c.is_default) ?? currencies[0])?.currency_code ?? null
  } catch {
    return null
  }
}

export const prepareSocialPostStep = createStep(
  "zernio-prepare-social-post",
  async (input: CreateSocialPostInput, { container }) => {
    const zernio = container.resolve<ZernioModuleService>(ZERNIO_MODULE)
    const query = container.resolve(ContainerRegistrationKeys.QUERY)
    const settings = await zernio.getResolvedSettings()
    const isAuto = input.trigger_type !== "manual"
    const skip = (reason: string) =>
      new StepResponse<PreparedSocialPost>({
        skip: true,
        reason,
        product_id: input.product_id,
        trigger_type: input.trigger_type,
      })

    const product = await loadSocialProduct(query as any, input.product_id)
    if (!product) {
      throw new MedusaError(MedusaError.Types.NOT_FOUND, `Product ${input.product_id} not found`)
    }
    if (isAuto && product.status !== "published") {
      return skip(`product status is ${product.status}`)
    }

    // Template: explicit id, else (auto triggers) the active template for the trigger.
    let template: any = null
    if (input.template_id) {
      template = await zernio.retrieveZernioTemplate(input.template_id)
    } else if (isAuto) {
      const [t] = await zernio.listZernioTemplates(
        { trigger_type: input.trigger_type, is_active: true },
        { take: 1, order: { updated_at: "DESC" } }
      )
      template = t ?? null
    }

    // Auto triggers need a template with explicit accounts, never a broadcast
    // to every connected account (same rule as the Shopify app).
    const accountIds: string[] =
      input.account_ids ??
      (Array.isArray(template?.account_ids) ? template.account_ids : [])
    if (isAuto && !template) {
      return skip(`no active template for ${input.trigger_type}`)
    }
    if (!accountIds.length) {
      if (isAuto) {
        return skip(`template "${template?.name}" has no accounts`)
      }
      throw new MedusaError(MedusaError.Types.INVALID_DATA, "Pick at least one account")
    }

    const currency = await getDefaultCurrency(query)
    const vars = buildTemplateVars(product, {
      storefrontUrl: settings.storefront_url,
      currency,
      oldPrice: input.old_price,
    })
    let content =
      input.content ??
      renderTemplate(template?.content || DEFAULT_TEMPLATES[input.trigger_type], vars)
    content = applyUtm(content, settings, input.trigger_type, product.handle)

    // Media: composer selection, else the product thumbnail.
    const client = zernio.getClient()
    const rawMedia = (input.media_urls ?? (product.thumbnail ? [product.thumbnail] : []))
      .filter(Boolean)
      .slice(0, 10)
    const ownImages = new Set([...(product.images ?? []), product.thumbnail].filter(Boolean))
    const mediaItems: NonNullable<CreatePostBody["mediaItems"]> = []
    for (const url of rawMedia) {
      // The server only ever downloads the product's own images (SSRF guard).
      // Other URLs must already be public HTTPS, which Zernio fetches itself.
      if (!isPublicHttpsUrl(url) && !ownImages.has(url)) {
        throw new MedusaError(
          MedusaError.Types.INVALID_DATA,
          "Images must be public HTTPS URLs or images of this product"
        )
      }
      try {
        mediaItems.push({
          type: "image",
          url: await ensurePublicMedia(client, url, {
            allowedHosts: zernio.getMediaHosts(),
          }),
        })
      } catch (err) {
        if (err instanceof MediaError) {
          throw new MedusaError(MedusaError.Types.INVALID_DATA, err.message)
        }
        throw err
      }
    }

    // Map account ids to platforms. Accounts may live in any profile.
    const accounts = await client.listAccounts()
    const hasMedia = mediaItems.length > 0
    const platforms: NonNullable<CreatePostBody["platforms"]> = []
    for (const id of accountIds) {
      const acc = accounts.find((a) => a._id === id)
      if (!acc) {
        continue
      }
      if (!hasMedia && MEDIA_REQUIRED_PLATFORMS.has(acc.platform.toLowerCase())) {
        continue
      }
      const custom = input.custom_content?.[id]
      platforms.push({
        platform: acc.platform,
        accountId: acc._id,
        ...(custom
          ? { customContent: applyUtm(custom, settings, input.trigger_type, product.handle) }
          : {}),
      })
    }
    if (!platforms.length) {
      if (isAuto) {
        return skip("none of the template's accounts can take this post")
      }
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "None of the selected accounts can take this post (Instagram, TikTok, Pinterest, YouTube and Snapchat need an image)."
      )
    }

    // Mode resolution. draftOnly wins over everything.
    let mode: PostMode = input.mode ?? (template?.post_mode as PostMode) ?? "draft"
    let scheduledFor: string | undefined
    if (mode === "schedule") {
      scheduledFor =
        input.scheduled_for ??
        computeScheduledFor(template?.delay_minutes, template?.publish_time, settings.timezone)
      if (!scheduledFor) {
        if (!isAuto) {
          throw new MedusaError(MedusaError.Types.INVALID_DATA, "Pick a date and time to schedule")
        }
        mode = "publish"
      } else if (new Date(scheduledFor).getTime() <= Date.now()) {
        throw new MedusaError(MedusaError.Types.INVALID_DATA, "Scheduled time must be in the future")
      }
    }
    if (settings.draft_only) {
      mode = "draft"
      scheduledFor = undefined
    }

    const body: CreatePostBody = {
      content,
      ...(mediaItems.length ? { mediaItems } : {}),
      platforms,
      timezone: settings.timezone,
      externalId: `medusa:${product.id}`,
      metadata: {
        source: "medusa",
        productId: product.id,
        productHandle: product.handle,
        triggerType: input.trigger_type,
      },
      ...(mode === "draft"
        ? { isDraft: true }
        : mode === "schedule"
          ? { scheduledFor }
          : { publishNow: true }),
    }

    return new StepResponse<PreparedSocialPost>({
      skip: false,
      product_id: product.id,
      product_title: product.title,
      trigger_type: input.trigger_type,
      body,
      platforms: platforms.map((p) => p.platform),
      status: mode === "draft" ? "draft" : mode === "schedule" ? "scheduled" : "publishing",
      scheduled_for: scheduledFor ?? null,
      idempotency_key: isAuto
        ? `medusa-${product.id}-${input.trigger_type}-${new Date().toISOString().slice(0, 13)}`
        : undefined,
    })
  }
)
