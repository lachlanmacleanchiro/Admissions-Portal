import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getStorageProvider } from "@/lib/storage";
import { TEMPLATE_IMAGE_PATH } from "@/lib/markdown";
import { NextRequest, NextResponse } from "next/server";

const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
const MAX_BYTES = 5 * 1024 * 1024;

/** Uploads an image for use in document templates (logos, letterheads, signatures). */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user || session.user.role !== "STAFF" || !session.user.isGlobalAdmin) {
    return new NextResponse(null, { status: 403 });
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose an image to upload." }, { status: 400 });
  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json({ error: "Use a PNG, JPG, GIF or WebP image." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Images must be 5 MB or smaller." }, { status: 400 });

  const { key } = await getStorageProvider().upload(Buffer.from(await file.arrayBuffer()), file.name, file.type);
  await prisma.templateImage.create({
    data: { storageKey: key, filename: file.name.slice(0, 200), mimeType: file.type, uploadedById: session.user.id },
  });

  return NextResponse.json({ url: `${TEMPLATE_IMAGE_PATH}${key}`, filename: file.name }, { status: 201 });
}
