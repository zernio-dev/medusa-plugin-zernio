import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { z } from "@medusajs/framework/zod"
import { parseBody, zernioService } from "../helpers"

const SettingsSchema = z.object({
  default_profile_id: z.string().nullable().optional(),
  default_account_ids: z.array(z.string()).optional(),
  timezone: z
    .string()
    .refine((tz) => {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: tz })
        return true
      } catch {
        return false
      }
    }, "unknown IANA timezone")
    .optional(),
  storefront_url: z
    .string()
    .refine((u) => /^https?:\/\/[^\s]+$/.test(u), "must be a URL starting with http(s)://")
    .nullable()
    .optional(),
  utm_enabled: z.boolean().optional(),
  auto_new_product: z.boolean().optional(),
  auto_price_drop: z.boolean().optional(),
  auto_back_in_stock: z.boolean().optional(),
})

/** GET /admin/zernio/settings */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  res.json({ settings: await zernioService(req).getResolvedSettings() })
}

/** POST /admin/zernio/settings */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = parseBody(SettingsSchema, req.body)
  const settings = await zernioService(req).saveSettings(body as any)
  res.json({ settings })
}
