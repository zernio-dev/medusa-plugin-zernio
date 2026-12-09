import type { TriggerType } from "./api"

export const PLATFORM_LABELS: Record<string, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  twitter: "X",
  x: "X",
  facebook: "Facebook",
  linkedin: "LinkedIn",
  pinterest: "Pinterest",
  threads: "Threads",
  bluesky: "Bluesky",
  reddit: "Reddit",
  snapchat: "Snapchat",
  telegram: "Telegram",
  googlebusiness: "Google Business",
  whatsapp: "WhatsApp",
}

export const PLATFORM_LIMITS: Record<string, number> = {
  twitter: 280,
  x: 280,
  bluesky: 300,
  threads: 500,
  pinterest: 500,
  snapchat: 250,
  googlebusiness: 1500,
  instagram: 2200,
  tiktok: 2200,
  linkedin: 3000,
  telegram: 4096,
  youtube: 5000,
  reddit: 40000,
  facebook: 63206,
}

export const MEDIA_REQUIRED = new Set(["instagram", "pinterest", "tiktok", "youtube", "snapchat"])

export function platformLabel(p: string) {
  return PLATFORM_LABELS[p?.toLowerCase()] ?? p
}

export const TRIGGER_LABELS: Record<TriggerType, string> = {
  manual: "Manual",
  new_product: "New product",
  price_drop: "Price drop",
  back_in_stock: "Back in stock",
}

export function statusColor(status: string): "green" | "orange" | "red" | "grey" | "blue" | "purple" {
  switch (status) {
    case "published":
      return "green"
    case "scheduled":
    case "publishing":
    case "pending_approval":
      return "blue"
    case "draft":
      return "grey"
    case "partial":
      return "orange"
    case "failed":
      return "red"
    case "deleted":
      return "purple"
    default:
      return "grey"
  }
}

export function formatDateTime(iso: string | null | undefined) {
  if (!iso) {
    return "—"
  }
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

/** Value for <input type="datetime-local"> from a Date, in local time. */
export function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
