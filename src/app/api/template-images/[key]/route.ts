import { prisma } from "@/lib/prisma";
import path from "path";
import fs from "fs/promises";

/**
 * Serves images uploaded for document templates. Public on purpose, so they load
 * in emails; only files registered as template images are served from here.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const image = await prisma.templateImage.findUnique({ where: { storageKey: key }, select: { mimeType: true } });
  if (!image) return new Response("Not found", { status: 404 });

  const uploadDir = path.join(process.cwd(), "uploads");
  const filePath = path.join(uploadDir, key);
  if (!filePath.startsWith(uploadDir + path.sep)) return new Response("Not found", { status: 404 });

  try {
    const file = await fs.readFile(filePath);
    return new Response(file, {
      headers: {
        "Content-Type": image.mimeType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
