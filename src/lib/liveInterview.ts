import "server-only";
import { prisma } from "@/lib/prisma";
import { findZoomLink, interviewStartMs } from "@/lib/ics";
import { formatInterviewTime } from "@/lib/interviewInvite";

/** How long after the start time an interview still shows as upcoming. */
const SHOW_FOR_MS = 3 * 60 * 60 * 1000;

export interface LiveInterview {
  sendId: string;
  startMs: number;
  when: string;
  zoomLink: string | null;
  location: string | null;
}

/** The applicant's booked interview: the latest invite, if it isn't cancelled or over. */
export async function getLiveInterview(applicationId: string): Promise<LiveInterview | null> {
  const sends = await prisma.documentSend.findMany({
    where: { applicationId },
    orderBy: { sentAt: "desc" },
    take: 20,
    select: { id: true, icsUid: true, fieldValues: true, bodyMarkdown: true, cancelledAt: true },
  });
  const latest = sends.find((s) => s.icsUid || (s.fieldValues as Record<string, string> | null)?.interviewDate);
  if (!latest || latest.cancelledAt) return null;

  const fieldValues = (latest.fieldValues as Record<string, string> | null) ?? null;
  const startMs = interviewStartMs(fieldValues, null);
  if (startMs == null || startMs + SHOW_FOR_MS < Date.now()) return null;

  return {
    sendId: latest.id,
    startMs,
    when: formatInterviewTime(startMs),
    zoomLink: fieldValues?.zoomLink ?? findZoomLink(latest.bodyMarkdown),
    location: fieldValues?.location ?? null,
  };
}
