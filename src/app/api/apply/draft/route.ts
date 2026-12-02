import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getStorageProvider } from "@/lib/storage";
import { APPLY_FILE_FIELDS, APPLY_FILE_MIME_TYPES, APPLY_MAX_FILE_SIZE, type ApplyFileField } from "@/lib/applyFiles";
import {
  draftExpiry,
  emailDraftSaved,
  findDraftWithPassword,
  purgeExpiredDrafts,
  readDraftFiles,
  type DraftFiles,
} from "@/lib/applicationDrafts";
import { normaliseDraftEmail, sanitiseDraftData, shouldEmailDraftSaved } from "@/lib/applicationDraftRules";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * "Save & exit": stores the applicant's unfinished application (answers + any
 * attached files), locked with the email and password from the account step.
 *
 * Multipart body: `payload` JSON { lookup?: { email, password }, email, password,
 * firstName, step, data, removeFiles?: string[] } plus optional file fields.
 * `lookup` is the email + password the saved application was opened with, in
 * case the applicant has since changed them.
 */
export async function POST(req: NextRequest) {
  const formData = await req.formData();
  let payload: {
    lookup?: { email?: string; password?: string };
    email?: string;
    password?: string;
    firstName?: string;
    step?: number;
    data?: unknown;
    removeFiles?: string[];
  };
  try {
    payload = JSON.parse(String(formData.get("payload") ?? "{}"));
  } catch {
    return Response.json({ error: "Your answers couldn't be read. Please try again." }, { status: 400 });
  }

  const email = normaliseDraftEmail(payload.email ?? "");
  const password = payload.password ?? "";
  if (!EMAIL_PATTERN.test(email)) return Response.json({ error: "Enter a valid email address to save your application." }, { status: 400 });
  if (password.length < 8) return Response.json({ error: "Create a password of at least 8 characters to save your application." }, { status: 400 });

  const data = sanitiseDraftData(payload.data);
  if (!data) return Response.json({ error: "Your answers couldn't be saved. Please try again." }, { status: 400 });
  const step = Number.isInteger(payload.step) ? Math.max(0, Math.min(Number(payload.step), 50)) : 0;

  const existingUser = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true } });
  if (existingUser) {
    return Response.json({ error: "An account with this email already exists. Log in to see your application." }, { status: 409 });
  }

  // Which saved application is this? The one they opened, or the one for this email.
  let draft: Awaited<ReturnType<typeof prisma.applicationDraft.findUnique>> = null;
  const lookupEmail = payload.lookup?.email ? normaliseDraftEmail(payload.lookup.email) : null;
  const lookupPassword = payload.lookup?.password ?? null;
  const credentials = lookupEmail && lookupPassword ? { email: lookupEmail, password: lookupPassword } : { email, password };
  const existing = await prisma.applicationDraft.findUnique({ where: { email: credentials.email }, select: { id: true, expiresAt: true } });
  if (existing && existing.expiresAt >= new Date()) {
    const found = await findDraftWithPassword(credentials.email, credentials.password);
    if (found.status === "locked") {
      return Response.json({ error: `Too many attempts. Try again in ${found.minutes} minute${found.minutes === 1 ? "" : "s"}.` }, { status: 423 });
    }
    if (found.status !== "ok") {
      return Response.json(
        { error: "There's already a saved application for this email. To keep working on it, sign in on the Applicant Portal sign-in page with this email and your password." },
        { status: 409 }
      );
    }
    draft = found.draft;
  } else if (lookupEmail) {
    // The application they opened has since expired; start a fresh save.
    draft = null;
  }
  if (existing && existing.expiresAt < new Date()) {
    await prisma.applicationDraft.delete({ where: { id: existing.id } }).catch(() => {});
  }

  // Changing email: make sure it isn't taken by another saved application.
  if (draft && draft.email !== email) {
    const clash = await prisma.applicationDraft.findUnique({ where: { email }, select: { id: true, expiresAt: true } });
    if (clash && clash.expiresAt >= new Date()) {
      return Response.json({ error: "There's already a saved application for the new email address you entered." }, { status: 409 });
    }
    if (clash) await prisma.applicationDraft.delete({ where: { id: clash.id } }).catch(() => {});
  }

  // Files: store new uploads, drop removed ones.
  const storage = getStorageProvider();
  const files: DraftFiles = draft ? readDraftFiles(draft.files) : {};
  const replacedKeys: string[] = [];
  for (const field of APPLY_FILE_FIELDS) {
    const file = formData.get(field);
    if (!(file instanceof File) || file.size === 0) continue;
    if (file.size > APPLY_MAX_FILE_SIZE) return Response.json({ error: `${file.name} is larger than 10MB.` }, { status: 400 });
    if (!APPLY_FILE_MIME_TYPES[field].includes(file.type)) return Response.json({ error: `${file.name} isn't an accepted file type.` }, { status: 400 });
    const { key, storedFilename } = await storage.upload(Buffer.from(await file.arrayBuffer()), file.name, file.type);
    if (files[field]) replacedKeys.push(files[field]!.key);
    files[field] = { key, storedFilename, filename: file.name, mimeType: file.type, sizeBytes: file.size };
  }
  for (const field of payload.removeFiles ?? []) {
    if ((APPLY_FILE_FIELDS as readonly string[]).includes(field) && files[field as ApplyFileField]) {
      replacedKeys.push(files[field as ApplyFileField]!.key);
      delete files[field as ApplyFileField];
    }
  }

  const now = new Date();
  const passwordHash = await bcrypt.hash(password, 12);
  const saved = draft
    ? await prisma.applicationDraft.update({
        where: { id: draft.id },
        data: { email, passwordHash, data: data as object, step, files: files as object, expiresAt: draftExpiry(now) },
      })
    : await prisma.applicationDraft.create({
        data: { email, passwordHash, data: data as object, step, files: files as object, expiresAt: draftExpiry(now) },
      });
  await Promise.all(replacedKeys.map((k) => storage.delete(k)));

  if (shouldEmailDraftSaved(draft?.lastEmailedAt ?? null, now)) {
    await emailDraftSaved(email, String(payload.firstName ?? ""));
    await prisma.applicationDraft.update({ where: { id: saved.id }, data: { lastEmailedAt: now } });
  }

  void purgeExpiredDrafts().catch(() => {});
  return Response.json({ success: true, savedAt: saved.updatedAt.toISOString() });
}

