import { test } from "node:test"
import assert from "node:assert/strict"
import { computeScheduledFor, zonedToUtc } from "../schedule"

const now = new Date("2026-12-09T10:00:00Z")

test("no delay and no time means publish now", () => {
  assert.equal(computeScheduledFor(null, null, "UTC", now), undefined)
})

test("delay shifts from now", () => {
  assert.equal(computeScheduledFor(30, null, "UTC", now), "2026-12-09T10:30:00.000Z")
})

test("HH:mm schedules the next occurrence in the store timezone", () => {
  // 09:00 Madrid (UTC+1 in December) already passed at 10:00Z → tomorrow 08:00Z
  assert.equal(computeScheduledFor(null, "09:00", "Europe/Madrid", now), "2026-12-10T08:00:00.000Z")
  // 18:00 Madrid today → 17:00Z
  assert.equal(computeScheduledFor(null, "18:00", "Europe/Madrid", now), "2026-12-09T17:00:00.000Z")
})

test("zonedToUtc handles DST", () => {
  assert.equal(zonedToUtc("2026-07-01T12:00:00", "America/New_York").toISOString(), "2026-07-01T16:00:00.000Z")
  assert.equal(zonedToUtc("2026-01-01T12:00:00", "America/New_York").toISOString(), "2026-01-01T17:00:00.000Z")
})
