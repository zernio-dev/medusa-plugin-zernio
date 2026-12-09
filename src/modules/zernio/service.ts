import { MedusaError, MedusaService } from "@medusajs/framework/utils"
import ZernioTemplate from "./models/template"
import ZernioPostLog from "./models/post-log"
import ZernioSettings from "./models/settings"
import ZernioProductSnapshot from "./models/snapshot"
import { ZernioClient } from "./client"

export type ZernioPluginOptions = {
  /** Zernio API key. Defaults to process.env.ZERNIO_API_KEY. */
  apiKey?: string
  /** Override the API base URL (testing). Defaults to the SDK default. */
  baseUrl?: string
  /** Default Zernio profile to pick accounts from. Editable in Settings → Zernio. */
  defaultProfileId?: string
  /** Accounts preselected in the composer. Editable in Settings → Zernio. */
  defaultAccountIds?: string[]
  /** Storefront product URL pattern, e.g. "https://shop.com/products/{{handle}}". */
  storefrontUrl?: string
  /** IANA timezone for "publish at HH:mm" templates. */
  timezone?: string
  /**
   * Safety switch: every post the plugin creates is saved as a Zernio draft,
   * whatever the composer or template asks for. Useful on staging stores.
   */
  draftOnly?: boolean
  /**
   * Hosts (host[:port]) the server may download non-public product images
   * from before re-uploading them to Zernio, e.g. ["localhost:9000"].
   * Default: any host except link-local / metadata / CGNAT addresses, and only
   * for the product's own images.
   */
  mediaHosts?: string[]
}

export type ResolvedSettings = {
  id: string
  default_profile_id: string | null
  default_account_ids: string[]
  timezone: string
  storefront_url: string | null
  utm_enabled: boolean
  auto_new_product: boolean
  auto_price_drop: boolean
  auto_back_in_stock: boolean
  draft_only: boolean
  api_key_configured: boolean
}

const SETTINGS_ID = "zrnset_default"

class ZernioModuleService extends MedusaService({
  ZernioTemplate,
  ZernioPostLog,
  ZernioSettings,
  ZernioProductSnapshot,
}) {
  protected readonly options_: ZernioPluginOptions
  protected client_: ZernioClient | null = null

  constructor(container: Record<string, unknown>, options: ZernioPluginOptions = {}) {
    // eslint-disable-next-line prefer-rest-params
    super(...arguments)
    this.options_ = options || {}
  }

  /** Options without the API key, safe to log or return. */
  getPublicOptions(): Omit<ZernioPluginOptions, "apiKey"> {
    const { apiKey: _apiKey, ...rest } = this.options_
    return rest
  }

  /** Optional allowlist of hosts the server may download product images from. */
  getMediaHosts(): string[] | undefined {
    return this.options_.mediaHosts?.length ? this.options_.mediaHosts : undefined
  }

  private apiKey(): string | undefined {
    return this.options_.apiKey || process.env.ZERNIO_API_KEY || undefined
  }

  isConfigured(): boolean {
    return !!this.apiKey()
  }

  /** The Zernio SDK client. Throws a clear error when no API key is configured. */
  getClient(): ZernioClient {
    const key = this.apiKey()
    if (!key) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        "Zernio API key is not configured. Set ZERNIO_API_KEY or the plugin's apiKey option."
      )
    }
    if (!this.client_) {
      this.client_ = new ZernioClient(key, this.options_.baseUrl)
    }
    return this.client_
  }

  /** Settings row merged over plugin options. Creates the row on first use. */
  async getResolvedSettings(): Promise<ResolvedSettings> {
    let [row] = await this.listZernioSettings({ id: SETTINGS_ID }, { take: 1 })
    if (!row) {
      row = await this.createZernioSettings({
        id: SETTINGS_ID,
        default_profile_id: this.options_.defaultProfileId ?? null,
        default_account_ids: (this.options_.defaultAccountIds ?? []) as any,
        timezone: this.options_.timezone || "UTC",
        storefront_url: this.options_.storefrontUrl ?? null,
      })
    }
    return {
      id: row.id,
      default_profile_id: row.default_profile_id ?? this.options_.defaultProfileId ?? null,
      default_account_ids: (Array.isArray(row.default_account_ids)
        ? row.default_account_ids
        : this.options_.defaultAccountIds ?? []) as string[],
      timezone: row.timezone || this.options_.timezone || "UTC",
      storefront_url: row.storefront_url || this.options_.storefrontUrl || null,
      utm_enabled: !!row.utm_enabled,
      auto_new_product: !!row.auto_new_product,
      auto_price_drop: !!row.auto_price_drop,
      auto_back_in_stock: !!row.auto_back_in_stock,
      draft_only: !!this.options_.draftOnly,
      api_key_configured: this.isConfigured(),
    }
  }

  async saveSettings(
    data: Partial<Omit<ResolvedSettings, "id" | "draft_only" | "api_key_configured">>
  ): Promise<ResolvedSettings> {
    await this.getResolvedSettings()
    await this.updateZernioSettings({ id: SETTINGS_ID, ...(data as any) })
    return this.getResolvedSettings()
  }

  /** True if a post for this product + trigger was logged inside the window. */
  async wasRecentlyPosted(
    productId: string,
    triggerType: string,
    windowMs: number
  ): Promise<boolean> {
    if (windowMs <= 0) {
      return false
    }
    const since = new Date(Date.now() - windowMs)
    const logs = await this.listZernioPostLogs(
      {
        product_id: productId,
        trigger_type: triggerType as any,
        created_at: { $gte: since },
        status: { $ne: "failed" },
      } as any,
      { take: 1 }
    )
    return logs.length > 0
  }

  async getSnapshot(productId: string) {
    const [snap] = await this.listZernioProductSnapshots({ product_id: productId }, { take: 1 })
    return snap ?? null
  }

  async upsertSnapshot(
    productId: string,
    data: {
      lowest_prices?: Record<string, number> | null
      available?: number | null
      status?: string | null
    }
  ) {
    const existing = await this.getSnapshot(productId)
    if (existing) {
      return this.updateZernioProductSnapshots({ id: existing.id, ...(data as any) })
    }
    return this.createZernioProductSnapshots({ product_id: productId, ...(data as any) })
  }
}

export default ZernioModuleService
