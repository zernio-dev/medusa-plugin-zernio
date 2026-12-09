import { useCallback, useEffect, useRef, useState } from "react"

declare const __BACKEND_URL__: string | undefined

const BASE = (() => {
  try {
    return typeof __BACKEND_URL__ !== "undefined" && __BACKEND_URL__ ? __BACKEND_URL__ : ""
  } catch {
    return ""
  }
})().replace(/\/$/, "")

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

/** Admin API call using the dashboard's session cookie. */
export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: init.method ?? "GET",
    credentials: "include",
    headers: init.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  })
  const json = await res.json().catch(() => null)
  if (!res.ok) {
    throw new ApiError(json?.message || `Request failed (${res.status})`, res.status)
  }
  return json as T
}

/** Minimal fetch hook (no react-query dependency, so the plugin bundles cleanly). */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState<boolean>(!!path)
  const seq = useRef(0)

  const reload = useCallback(async () => {
    if (!path) {
      return
    }
    const id = ++seq.current
    setLoading(true)
    try {
      const out = await api<T>(path)
      if (id === seq.current) {
        setData(out)
        setError(null)
      }
    } catch (e: any) {
      if (id === seq.current) {
        setError(e?.message ?? "Request failed")
      }
    } finally {
      if (id === seq.current) {
        setLoading(false)
      }
    }
  }, [path])

  useEffect(() => {
    reload()
  }, [reload])

  return { data, error, loading, reload, setData }
}

// ---- Types shared by the admin screens -------------------------------------

export type Account = {
  id: string
  platform: string
  username: string
  display_name: string
  avatar: string | null
  is_active: boolean
  profile_id: string | null
}

export type Settings = {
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

export type StatusResponse = {
  connected: boolean
  error?: string
  plan?: string | null
  settings: Settings
  profiles: Array<{ id: string; name: string; is_default: boolean }>
  accounts: Account[]
}

export type TriggerType = "manual" | "new_product" | "price_drop" | "back_in_stock"
export type PostMode = "publish" | "schedule" | "draft"

export type Template = {
  id: string
  name: string
  trigger_type: TriggerType
  content: string
  account_ids: string[] | null
  is_active: boolean
  post_mode: PostMode
  delay_minutes: number | null
  publish_time: string | null
}

export type PostRow = {
  id: string
  product_id: string
  product_title: string | null
  trigger_type: TriggerType
  zernio_post_id: string | null
  status: string
  scheduled_for: string | null
  platforms: string[]
  error_message: string | null
  created_at: string
  live: null | {
    id: string
    status: string
    content: string
    scheduled_for: string | null
    published_at: string | null
    media: string[]
    platforms: Array<{
      platform: string
      account: string
      status: string | null
      url: string | null
      error: string | null
    }>
  }
  live_error: string | null
}

export type PostsResponse = { posts: PostRow[]; count: number; limit: number; offset: number }

export type PreviewResponse = {
  content: string
  images: string[]
  vars: Record<string, string>
  product: { id: string; title: string; status: string }
}
