import { test } from "node:test";
import assert from "node:assert/strict";
import { draftLockState, normaliseDraftEmail, sanitiseDraftData, shouldEmailDraftSaved, DRAFT_MAX_DATA_BYTES } from "./applicationDraftRules";

test("draft emails are matched case- and space-insensitively", () => {
  assert.equal(normaliseDraftEmail("  Aroha@Example.COM "), "aroha@example.com");
});

test("a draft is locked until lockedUntil passes", () => {
  const now = new Date("2026-12-04T10:00:00Z");
  assert.deepEqual(draftLockState({ lockedUntil: null }, now), { locked: false });
  assert.deepEqual(draftLockState({ lockedUntil: new Date("2026-12-04T09:59:00Z") }, now), { locked: false });
  assert.deepEqual(draftLockState({ lockedUntil: new Date("2026-12-04T10:14:10Z") }, now), { locked: true, minutesLeft: 15 });
});

test("the saved-application email isn't re-sent within the cooldown", () => {
  const now = new Date("2026-12-04T10:00:00Z");
  assert.equal(shouldEmailDraftSaved(null, now), true);
  assert.equal(shouldEmailDraftSaved(new Date("2026-12-04T09:55:00Z"), now), false);
  assert.equal(shouldEmailDraftSaved(new Date("2026-12-04T09:49:00Z"), now), true);
});

test("saved data never includes the password and is size-capped", () => {
  assert.deepEqual(sanitiseDraftData({ firstName: "A", password: "secret123" }), { firstName: "A" });
  assert.equal(sanitiseDraftData(null), null);
  assert.equal(sanitiseDraftData([1, 2]), null);
  assert.equal(sanitiseDraftData({ big: "x".repeat(DRAFT_MAX_DATA_BYTES + 10) }), null);
});
