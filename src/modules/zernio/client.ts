import Zernio from "@zernio/node"

/**
 * Thin, typed facade over the official `@zernio/node` SDK covering only what
 * the plugin needs. The SDK returns `{ data, request, response }` and throws a
 * ZernioApiError (with `statusCode`) on non-2xx responses.
 */

export type ZernioAccount = {
  _id: string
  platform: string
  username?: string
  displayName?: string
  profilePicture?: string
  isActive?: boolean
  profileId?: { _id: string; name: string } | string
}

export type ZernioProfile = {
  _id: string
  name: string
  isDefault?: boolean
  color?: string
}

export type ZernioPostPlatform = {
  platform: string
  accountId: string | { _id: string; username?: string; platform?: string }
  status?: string
  platformPostUrl?: string
  errorMessage?: string
  scheduledFor?: string
  publishedAt?: string
}

export type ZernioPost = {
  _id: string
  content?: string
  status: string
  scheduledFor?: string
  publishedAt?: string
  externalId?: string | null
  mediaItems?: Array<{ type?: string; url: string }>
  platforms: ZernioPostPlatform[]
  metadata?: Record<string, unknown>
  createdAt?: string
  updatedAt?: string
}

export type CreatePostBody = {
  content: string
  mediaItems?: Array<{ type?: "image" | "video" | "gif"; url: string }>
  platforms?: Array<{ platform: string; accountId: string; customContent?: string }>
  scheduledFor?: string
  publishNow?: boolean
  isDraft?: boolean
  timezone?: string
  externalId?: string
  metadata?: Record<string, unknown>
}

export type UsageStats = {
  planName?: string
  hasAccess?: boolean
  limits?: Record<string, number>
  usage?: Record<string, unknown>
}

export class ZernioClient {
  private sdk: any

  constructor(apiKey: string, baseURL?: string) {
    this.sdk = new Zernio({ apiKey, ...(baseURL ? { baseURL } : {}) } as any)
  }

  private static unwrap<T>(res: any): T {
    return (res && typeof res === "object" && "data" in res ? res.data : res) as T
  }

  async getUsage(): Promise<UsageStats> {
    return ZernioClient.unwrap<UsageStats>(await this.sdk.usage.getUsageStats())
  }

  async listProfiles(): Promise<ZernioProfile[]> {
    const data = ZernioClient.unwrap<any>(await this.sdk.profiles.listProfiles())
    return (Array.isArray(data) ? data : data?.profiles) ?? []
  }

  async listAccounts(profileId?: string | null): Promise<ZernioAccount[]> {
    const data = ZernioClient.unwrap<any>(
      await this.sdk.accounts.listAccounts(
        profileId ? { query: { profileId } } : undefined
      )
    )
    return (Array.isArray(data) ? data : data?.accounts) ?? []
  }

  async createPost(body: CreatePostBody, idempotencyKey?: string): Promise<ZernioPost> {
    const data = ZernioClient.unwrap<any>(
      await this.sdk.posts.createPost({
        body,
        ...(idempotencyKey ? { idempotencyKey } : {}),
      })
    )
    return (data?.post ?? data) as ZernioPost
  }

  async getPost(id: string): Promise<ZernioPost> {
    const data = ZernioClient.unwrap<any>(
      await this.sdk.posts.getPost({ path: { postId: id } })
    )
    return (data?.post ?? data) as ZernioPost
  }

  async deletePost(id: string): Promise<void> {
    await this.sdk.posts.deletePost({ path: { postId: id } })
  }

  async listPosts(query: {
    externalId?: string
    status?: string
    limit?: number
    page?: number
  }): Promise<{ posts: ZernioPost[]; total?: number }> {
    const data = ZernioClient.unwrap<any>(await this.sdk.posts.listPosts({ query }))
    return {
      posts: (Array.isArray(data) ? data : data?.posts) ?? [],
      total: data?.pagination?.total,
    }
  }

  /** Upload a file to Zernio storage and return its public URL. */
  async uploadMedia(bytes: ArrayBuffer, filename: string, contentType: string): Promise<string> {
    const presign = ZernioClient.unwrap<any>(
      await this.sdk.media.getMediaPresignedUrl({ body: { filename, contentType } })
    )
    const put = await fetch(presign.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": contentType },
      body: bytes,
    })
    if (!put.ok) {
      throw new Error(`Media upload failed with HTTP ${put.status}`)
    }
    return presign.publicUrl
  }
}

/** Remove anything that looks like a Zernio API key from a string. */
export function redactSecrets(text: string): string {
  let out = text.replace(/sk_[A-Za-z0-9_-]{8,}/g, "sk_[redacted]")
  const key = process.env.ZERNIO_API_KEY
  if (key && key.length >= 8) {
    out = out.split(key).join("[redacted]")
  }
  return out
}

/** Readable, redacted message from an SDK error. Never includes request headers. */
export function zernioErrorMessage(err: unknown): string {
  const e = err as { message?: string; statusCode?: number; code?: string }
  const status = e?.statusCode ? ` (HTTP ${e.statusCode})` : ""
  return redactSecrets(`${e?.message || "Unknown Zernio error"}${status}`)
}
