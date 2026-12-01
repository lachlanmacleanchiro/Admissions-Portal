/** Rules for saved (unfinished) applications. Kept free of I/O so they can be unit tested. */

export const DRAFT_TTL_DAYS = 30;
export const DRAFT_MAX_FAILED_ATTEMPTS = 5;
export const DRAFT_LOCK_MINUTES = 15;
/** Don't re-send the "your application is saved" email more often than this. */
export const DRAFT_EMAIL_COOLDOWN_MINUTES = 10;
/** Cap on the saved answers, so a bad client can't store huge blobs. */
export const DRAFT_MAX_DATA_BYTES = 200_000;

export function normaliseDraftEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function draftLockState(
  draft: { lockedUntil: Date | null },
  now: Date
): { locked: true; minutesLeft: number } | { locked: false } {
  if (draft.lockedUntil && draft.lockedUntil > now) {
    return { locked: true, minutesLeft: Math.max(1, Math.ceil((draft.lockedUntil.getTime() - now.getTime()) / 60000)) };
  }
  return { locked: false };
}

export function shouldEmailDraftSaved(lastEmailedAt: Date | null, now: Date): boolean {
  return !lastEmailedAt || now.getTime() - lastEmailedAt.getTime() >= DRAFT_EMAIL_COOLDOWN_MINUTES * 60 * 1000;
}

/** Strips anything that isn't plain answer data (and the password) before saving. */
export function sanitiseDraftData(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { password: _password, ...rest } = value as Record<string, unknown>;
  void _password;
  if (JSON.stringify(rest).length > DRAFT_MAX_DATA_BYTES) return null;
  return rest;
}
