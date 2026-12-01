import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getStorageProvider } from "@/lib/storage";
import { sendEmail, buildAppUrl } from "@/lib/email";
import { APPLY_FILE_FIELDS, type ApplyFileField, type StoredApplyFile } from "@/lib/applyFiles";
import { draftLockState, normaliseDraftEmail, DRAFT_TTL_DAYS, DRAFT_MAX_FAILED_ATTEMPTS, DRAFT_LOCK_MINUTES } from "@/lib/applicationDraftRules";

export type DraftFiles = Partial<Record<ApplyFileField, StoredApplyFile>>;

export function draftExpiry(now = new Date()) {
  return new Date(now.getTime() + DRAFT_TTL_DAYS * 24 * 60 * 60 * 1000);
}

export function readDraftFiles(value: unknown): DraftFiles {
  const files: DraftFiles = {};
  if (!value || typeof value !== "object") return files;
  for (const field of APPLY_FILE_FIELDS) {
    const f = (value as Record<string, unknown>)[field] as StoredApplyFile | undefined;
    if (f && typeof f.key === "string" && typeof f.filename === "string") files[field] = f;
  }
  return files;
}

export type DraftLookup =
  | { status: "ok"; draft: NonNullable<Awaited<ReturnType<typeof prisma.applicationDraft.findUnique>>> }
  | { status: "not_found" | "wrong_password" }
  | { status: "locked"; minutes: number };

/**
 * Finds a saved application by email and checks the password. Repeated wrong
 * passwords lock it for a while, so it can't be guessed.
 */
export async function findDraftWithPassword(email: string, password: string): Promise<DraftLookup> {
  const draft = await prisma.applicationDraft.findUnique({ where: { email: normaliseDraftEmail(email) } });
  if (!draft || draft.expiresAt < new Date()) return { status: "not_found" };

  const lock = draftLockState(draft, new Date());
  if (lock.locked) return { status: "locked", minutes: lock.minutesLeft };

  if (!(await bcrypt.compare(password, draft.passwordHash))) {
    const failedAttempts = draft.failedAttempts + 1;
    await prisma.applicationDraft.update({
      where: { id: draft.id },
      data: failedAttempts >= DRAFT_MAX_FAILED_ATTEMPTS
        ? { failedAttempts: 0, lockedUntil: new Date(Date.now() + DRAFT_LOCK_MINUTES * 60 * 1000) }
        : { failedAttempts },
    });
    return { status: "wrong_password" };
  }

  if (draft.failedAttempts > 0 || draft.lockedUntil) {
    await prisma.applicationDraft.update({ where: { id: draft.id }, data: { failedAttempts: 0, lockedUntil: null } });
  }
  return { status: "ok", draft };
}

/** Deletes a draft and any files uploaded to it, except those listed in `keepKeys`. */
export async function deleteDraft(id: string, files: DraftFiles, keepKeys: string[] = []) {
  const storage = getStorageProvider();
  await prisma.applicationDraft.delete({ where: { id } }).catch(() => {});
  await Promise.all(
    Object.values(files)
      .filter((f) => f && !keepKeys.includes(f.key))
      .map((f) => storage.delete(f!.key))
  );
}

/** Removes expired drafts and their files. Called opportunistically on save. */
export async function purgeExpiredDrafts() {
  const expired = await prisma.applicationDraft.findMany({
    where: { expiresAt: { lt: new Date() } },
    select: { id: true, files: true },
    take: 50,
  });
  for (const d of expired) await deleteDraft(d.id, readDraftFiles(d.files));
}

/** Emails the applicant how to continue their saved application. Never throws. */
export async function emailDraftSaved(email: string, firstName: string) {
  try {
    const continueUrl = buildAppUrl(`/apply?continue=1&email=${encodeURIComponent(email)}`);
    const safeName = firstName.replace(/[<>&"]/g, "");
    await sendEmail({
      to: email,
      subject: "Your NZCC application is saved",
      bodyHtml: `<p>Kia ora ${safeName || "there"},</p>
<p>Your application to the New Zealand College of Chiropractic has been saved. You can pick up where you left off on any device — your phone, tablet or computer.</p>
<p><strong>To continue:</strong></p>
<ol style="padding-left:20px; margin:0 0 16px;">
<li style="margin-bottom:6px;">Open the link below (or go to the application page and choose <strong>Continue a saved application</strong>).</li>
<li style="margin-bottom:6px;">Enter this email address and the password you created.</li>
</ol>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin: 20px 0;"><tr><td style="border-radius:8px; background-color:#00733F;"><a href="${continueUrl}" style="display:inline-block; padding: 12px 24px; font-size:14px; font-weight:600; color:#ffffff; text-decoration:none; border-radius:8px;">Continue my application</a></td></tr></table>
<p>Saved applications are kept for ${DRAFT_TTL_DAYS} days after you last save, so please submit yours before then.</p>
<p>If you didn't start an application with NZCC, you can ignore this email.</p>
<p>Ngā mihi,<br/>The Admissions Team<br/>New Zealand College of Chiropractic</p>`,
    });
  } catch (err) {
    console.error("emailDraftSaved failed", err);
  }
}
