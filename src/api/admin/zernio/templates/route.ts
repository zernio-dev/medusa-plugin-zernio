import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { parseBody, zernioService } from "../helpers"
import { TemplateSchema } from "./schema"

/** GET /admin/zernio/templates */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const templates = await zernioService(req).listZernioTemplates(
    {},
    { order: { created_at: "ASC" } }
  )
  res.json({ templates })
}

/** POST /admin/zernio/templates */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = parseBody(TemplateSchema, req.body)
  const template = await zernioService(req).createZernioTemplates(body as any)
  res.status(201).json({ template })
}
