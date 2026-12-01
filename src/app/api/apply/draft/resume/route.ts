import { findDraftWithPassword, readDraftFiles } from "@/lib/applicationDrafts";

const NO_MATCH = "We couldn't find a saved application with that email and password.";

/** "Continue a saved application": returns the saved answers for the right email + password. */
export async function POST(req: Request) {
  const { email, password } = await req.json().catch(() => ({}));
  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
    return Response.json({ error: "Enter the email and password you used when you saved your application." }, { status: 400 });
  }

  const found = await findDraftWithPassword(email, password);
  if (found.status === "locked") {
    return Response.json({ error: `Too many attempts. Try again in ${found.minutes} minute${found.minutes === 1 ? "" : "s"}.` }, { status: 423 });
  }
  // Same message whether the email or the password is wrong, so it doesn't reveal who has applied.
  if (found.status !== "ok") return Response.json({ error: NO_MATCH }, { status: 401 });

  const { draft } = found;
  const files = Object.fromEntries(
    Object.entries(readDraftFiles(draft.files)).map(([field, f]) => [field, { filename: f!.filename, sizeBytes: f!.sizeBytes }])
  );
  return Response.json({
    email: draft.email,
    step: draft.step,
    data: draft.data,
    files,
    savedAt: draft.updatedAt.toISOString(),
  });
}
