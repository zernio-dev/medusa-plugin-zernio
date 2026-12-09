/**
 * Scheduling helpers, ported from zernio-shopify (computeScheduledFor/zonedToUtc).
 */

/**
 * Convert a wall-clock string ("YYYY-MM-DDTHH:mm:ss") in an IANA timezone to a
 * UTC Date. Handles DST by measuring the zone offset at that instant.
 */
export function zonedToUtc(wallClock: string, timeZone: string): Date {
  const asUtc = new Date(wallClock + "Z")
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
  const parts = fmt.formatToParts(asUtc)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0)
  const zoned = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") % 24,
    get("minute"),
    get("second")
  )
  const offsetMs = zoned - asUtc.getTime()
  return new Date(asUtc.getTime() - offsetMs)
}

/**
 * When an auto-post should go out.
 *
 *  - delayMinutes > 0  → now + delay
 *  - time "HH:mm"      → next occurrence of that wall-clock time in `timeZone`
 *  - neither           → undefined (publish immediately)
 */
export function computeScheduledFor(
  delayMinutes: number | null | undefined,
  time: string | null | undefined,
  timeZone: string,
  now: Date = new Date()
): string | undefined {
  if (delayMinutes && delayMinutes > 0) {
    return new Date(now.getTime() + delayMinutes * 60_000).toISOString()
  }
  if (time && /^\d{2}:\d{2}$/.test(time)) {
    const [hh, mm] = time.split(":").map(Number)
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
    const parts = fmt.formatToParts(now)
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ""
    const dateStr = `${get("year")}-${get("month")}-${get("day")}`
    const wall = `${dateStr}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00`
    let target = zonedToUtc(wall, timeZone)
    if (target.getTime() <= now.getTime()) {
      target = new Date(target.getTime() + 24 * 60 * 60_000)
    }
    return target.toISOString()
  }
  return undefined
}
