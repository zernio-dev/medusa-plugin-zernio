import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { zernioErrorMessage } from "../../../../modules/zernio/client"
import { zernioService } from "../helpers"

/**
 * GET /admin/zernio/status
 * Connection check plus everything the settings page and composer need in one
 * call: settings, plan, profiles and connected accounts.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const zernio = zernioService(req)
  const settings = await zernio.getResolvedSettings()
  if (!settings.api_key_configured) {
    return res.json({
      connected: false,
      error: "ZERNIO_API_KEY is not set",
      settings,
      profiles: [],
      accounts: [],
    })
  }
  try {
    const client = zernio.getClient()
    const [usage, profiles, accounts] = await Promise.all([
      client.getUsage(),
      client.listProfiles(),
      client.listAccounts(),
    ])
    res.json({
      connected: true,
      plan: usage?.planName ?? null,
      settings,
      profiles: profiles.map((p) => ({ id: p._id, name: p.name, is_default: !!p.isDefault })),
      accounts: accounts.map((a) => ({
        id: a._id,
        platform: a.platform,
        username: a.username ?? a.displayName ?? "",
        display_name: a.displayName ?? a.username ?? "",
        avatar: a.profilePicture ?? null,
        is_active: a.isActive !== false,
        profile_id: typeof a.profileId === "string" ? a.profileId : a.profileId?._id ?? null,
      })),
    })
  } catch (err) {
    res.json({
      connected: false,
      error: zernioErrorMessage(err),
      settings,
      profiles: [],
      accounts: [],
    })
  }
}
