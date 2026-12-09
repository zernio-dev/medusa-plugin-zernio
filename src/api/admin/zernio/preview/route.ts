import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { z } from "@medusajs/framework/zod"
import { loadSocialProduct } from "../../../../lib/product"
import { DEFAULT_TEMPLATES, renderTemplate } from "../../../../lib/template"
import {
  applyUtm,
  buildTemplateVars,
  getDefaultCurrency,
} from "../../../../workflows/steps/prepare-social-post"
import { parseBody, zernioService } from "../helpers"

const PreviewSchema = z.object({
  product_id: z.string().min(1),
  template_id: z.string().optional(),
  content: z.string().optional(),
  trigger_type: z.enum(["manual", "new_product", "price_drop", "back_in_stock"]).default("manual"),
})

/**
 * POST /admin/zernio/preview
 * Render a template (or raw text) for a product: the composer's starting caption.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = parseBody(PreviewSchema, req.body)
  const zernio = zernioService(req)
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const settings = await zernio.getResolvedSettings()

  const product = await loadSocialProduct(query as any, body.product_id)
  if (!product) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, `Product ${body.product_id} not found`)
  }

  let source = body.content
  if (!source && body.template_id) {
    source = (await zernio.retrieveZernioTemplate(body.template_id)).content
  }
  source = source || DEFAULT_TEMPLATES[body.trigger_type]

  const vars = buildTemplateVars(product, {
    storefrontUrl: settings.storefront_url,
    currency: await getDefaultCurrency(query),
  })
  const content = applyUtm(renderTemplate(source, vars), settings, body.trigger_type, product.handle)

  res.json({
    content,
    vars,
    images: product.images,
    product: { id: product.id, title: product.title, status: product.status },
  })
}
