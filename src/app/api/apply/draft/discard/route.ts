import { deleteDraft, findDraftWithPassword, readDraftFiles } from "@/lib/applicationDrafts";

/** "Start over": permanently deletes a saved application and its files. */
export async function POST(req: Request) {
  const { email, password } = await req.json().catch(() => ({}));
  if (typeof email !== "string" || typeof password !== "string") {
    return Response.json({ error: "Missing email or password." }, { status: 400 });
  }
  const found = await findDraftWithPassword(email, password);
  if (found.status === "locked") return Response.json({ error: "Too many attempts. Try again later." }, { status: 423 });
  if (found.status === "ok") await deleteDraft(found.draft.id, readDraftFiles(found.draft.files));
  return Response.json({ success: true });
}
