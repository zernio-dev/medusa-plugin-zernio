import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { z } from "@medusajs/framework/zod"
import { createSocialPostWorkflow } from "../../../../workflows/create-social-post"
import { redactSecrets, type ZernioPost } from "../../../../modules/zernio/client"
import { parseBody, toMedusaError, zernioService } from "../helpers"

const CreatePostSchema = z.object({
  product_id: z.string().min(1),
  content: z.string().min(1).max(63206),
  account_ids: z.array(z.string()).min(1, "pick at least one account"),
  custom_content: z.record(z.string(), z.string()).optional(),
  media_urls: z.array(z.string().url()).max(10).optional(),
  template_id: z.string().optional(),
  mode: z.enum(["publish", "schedule", "draft"]),
  scheduled_for: z.string().datetime({ offset: true }).optional(),
})

function summarize(post: ZernioPost | null) {
  if (!post) {
    return null
  }
  return {
    id: post._id,
    status: post.status,
    content: post.content ?? "",
    scheduled_for: post.status === "draft" ? null : post.scheduledFor ?? null,
    published_at: post.publishedAt ?? null,
    media: (post.mediaItems ?? []).map((m) => m.url),
    platforms: (post.platforms ?? []).map((p) => ({
      platform: p.platform,
      account:
        typeof p.accountId === "string" ? p.accountId : p.accountId?.username ?? p.accountId?._id,
      status: p.status ?? null,
      url: p.platformPostUrl ?? null,
      error: p.errorMessage ?? null,
    })),
  }
}

/**
 * GET /admin/zernio/posts?product_id=&limit=&offset=
 * Post history: the plugin's log rows, each refreshed with its live status from
 * the Zernio API (status, per-platform result and post URLs).
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const zernio = zernioService(req)
  const productId = (req.query.product_id as string) || undefined
  const limit = Math.min(Number(req.query.limit) || 20, 50)
  const offset = Number(req.query.offset) || 0

  const [logs, count] = await zernio.listAndCountZernioPostLogs(
    productId ? { product_id: productId } : {},
    { take: limit, skip: offset, order: { created_at: "DESC" } }
  )

  let client: ReturnType<typeof zernio.getClient> | null = null
  try {
    client = zernio.isConfigured() ? zernio.getClient() : null
  } catch {
    client = null
  }

  const posts = await Promise.all(
    logs.map(async (log) => {
      let live: ZernioPost | null = null
      let liveError: string | null = null
      if (client && log.zernio_post_id) {
        try {
          live = await client.getPost(log.zernio_post_id)
        } catch (err: any) {
          liveError =
            err?.statusCode === 404 ? "deleted in Zernio" : redactSecrets(err?.message ?? "unavailable")
        }
      }
      const status = live?.status ?? (liveError === "deleted in Zernio" ? "deleted" : log.status)
      if (status !== log.status && log.zernio_post_id) {
        await zernio.updateZernioPostLogs({ id: log.id, status }).catch(() => undefined)
      }
      return {
        id: log.id,
        product_id: log.product_id,
        product_title: log.product_title,
        trigger_type: log.trigger_type,
        zernio_post_id: log.zernio_post_id,
        status,
        // Zernio stamps drafts with a placeholder scheduledFor; only show real schedules.
        scheduled_for: status === "draft" ? null : live?.scheduledFor ?? log.scheduled_for,
        platforms: (log.platforms as unknown as string[]) ?? [],
        error_message: log.error_message,
        created_at: log.created_at,
        live: summarize(live),
        live_error: liveError,
      }
    })
  )

  res.json({ posts, count, limit, offset })
}

/** POST /admin/zernio/posts — create a post from the product composer. */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = parseBody(CreatePostSchema, req.body)
  try {
    const { result } = await createSocialPostWorkflow(req.scope).run({
      input: { ...body, trigger_type: "manual" },
    })
    res.status(201).json(result)
  } catch (err) {
    throw toMedusaError(err)
  }
}
