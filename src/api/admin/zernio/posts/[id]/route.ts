import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { toMedusaError, zernioService } from "../../helpers"

/**
 * DELETE /admin/zernio/posts/:id
 * :id is the plugin's log id. Deletes the post in Zernio (cancels a scheduled
 * post or removes a draft) and marks the log row as deleted.
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const zernio = zernioService(req)
  const log = await zernio.retrieveZernioPostLog(req.params.id)
  if (log.zernio_post_id) {
    try {
      await zernio.getClient().deletePost(log.zernio_post_id)
    } catch (err: any) {
      if (err?.statusCode !== 404) {
        throw toMedusaError(err)
      }
    }
  }
  await zernio.updateZernioPostLogs({ id: log.id, status: "deleted" })
  res.json({ id: log.id, object: "zernio_post", deleted: true })
}
