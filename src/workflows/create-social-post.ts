import {
  createStep,
  createWorkflow,
  StepResponse,
  transform,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk"
import { ZERNIO_MODULE } from "../modules/zernio"
import type ZernioModuleService from "../modules/zernio/service"
import {
  prepareSocialPostStep,
  type CreateSocialPostInput,
  type PreparedSocialPost,
} from "./steps/prepare-social-post"

/** Create the post in Zernio. Compensation deletes it so a failed workflow leaves nothing behind. */
export const createZernioPostStep = createStep(
  "zernio-create-post",
  async (prepared: PreparedSocialPost, { container }) => {
    if (prepared.skip) {
      return new StepResponse(null, null)
    }
    const zernio = container.resolve<ZernioModuleService>(ZERNIO_MODULE)
    const post = await zernio.getClient().createPost(prepared.body, prepared.idempotency_key)
    return new StepResponse({ id: post._id, status: post.status }, post._id)
  },
  async (postId, { container }) => {
    if (!postId) {
      return
    }
    const zernio = container.resolve<ZernioModuleService>(ZERNIO_MODULE)
    await zernio.getClient().deletePost(postId).catch(() => undefined)
  }
)

export const logZernioPostStep = createStep(
  "zernio-log-post",
  async (
    input: { prepared: PreparedSocialPost; post: { id: string; status: string } | null },
    { container }
  ) => {
    const { prepared, post } = input
    if (prepared.skip || !post) {
      return new StepResponse(null, null)
    }
    const zernio = container.resolve<ZernioModuleService>(ZERNIO_MODULE)
    const log = await zernio.createZernioPostLogs({
      product_id: prepared.product_id,
      product_title: prepared.product_title,
      zernio_post_id: post.id,
      trigger_type: prepared.trigger_type,
      status: post.status || prepared.status,
      platforms: prepared.platforms as any,
      scheduled_for: prepared.scheduled_for ? new Date(prepared.scheduled_for) : null,
    })
    return new StepResponse(log, log.id)
  },
  async (logId, { container }) => {
    if (!logId) {
      return
    }
    const zernio = container.resolve<ZernioModuleService>(ZERNIO_MODULE)
    await zernio.deleteZernioPostLogs(logId)
  }
)

export type CreateSocialPostResult = {
  skipped: boolean
  reason?: string
  post_id?: string
  status?: string
  log_id?: string
}

/**
 * Turn a Medusa product into a Zernio post: render the caption, resolve
 * accounts and media, create the post (draft, scheduled or published) and log it.
 */
export const createSocialPostWorkflow = createWorkflow(
  "zernio-create-social-post",
  (input: CreateSocialPostInput) => {
    const prepared = prepareSocialPostStep(input)
    const post = createZernioPostStep(prepared)
    const log = logZernioPostStep({ prepared, post })

    const result = transform({ prepared, post, log }, ({ prepared, post, log }) => {
      if (prepared.skip) {
        return { skipped: true, reason: prepared.reason } as CreateSocialPostResult
      }
      return {
        skipped: false,
        post_id: post?.id,
        status: post?.status,
        log_id: (log as any)?.id,
      } as CreateSocialPostResult
    })

    return new WorkflowResponse(result)
  }
)

export default createSocialPostWorkflow
