import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { parseBody, zernioService } from "../../helpers"
import { TemplateSchema } from "../schema"

/** GET /admin/zernio/templates/:id */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const template = await zernioService(req).retrieveZernioTemplate(req.params.id)
  res.json({ template })
}

/** POST /admin/zernio/templates/:id (partial update) */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const zernio = zernioService(req)
  await zernio.retrieveZernioTemplate(req.params.id)
  const body = parseBody(TemplateSchema.partial(), req.body)
  const template = await zernio.updateZernioTemplates({ id: req.params.id, ...(body as any) })
  res.json({ template })
}

/** DELETE /admin/zernio/templates/:id */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  await zernioService(req).deleteZernioTemplates(req.params.id)
  res.json({ id: req.params.id, object: "zernio_template", deleted: true })
}
