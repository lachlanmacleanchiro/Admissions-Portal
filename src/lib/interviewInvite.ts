import "server-only";
import { getEmailConfig } from "@/lib/email";
import { buildIcs } from "@/lib/ics";

/** Calendar id for an applicant's interview invite. Older sends didn't store one, so it can be rebuilt. */
export function interviewIcsUid(applicationId: string, startMs: number) {
  return `interview-${applicationId}-${startMs}@nzcc-admissions`;
}

/**
 * The applicant's calendar invite, as an email attachment. Sent as a meeting
 * request so a later cancellation (same uid, higher sequence) updates it.
 */
export async function interviewIcsAttachment(input: {
  uid: string;
  startMs: number;
  link: string | null;
  location?: string | null;
  student: { name: string; email: string };
  cancel?: boolean;
}) {
  const config = await getEmailConfig();
  const organizer = config.fromAddress ? { name: config.fromName || "NZCC Admissions", email: config.fromAddress } : null;
  // A meeting request needs an organizer; without one, fall back to a plain event.
  const method = input.cancel ? "CANCEL" : organizer ? "REQUEST" : "PUBLISH";
  return {
    filename: input.cancel ? "NZCC-interview-cancelled.ics" : "NZCC-interview.ics",
    contentType: `text/calendar; charset=utf-8; method=${method}`,
    content: buildIcs({
      uid: input.uid,
      title: "NZCC admissions interview",
      startMs: input.startMs,
      method,
      sequence: input.cancel ? 1 : 0,
      organizer,
      attendee: input.student,
      location: input.link ?? input.location ?? null,
      url: input.link,
      description: input.cancel
        ? "This interview has been cancelled. The admissions team will be in touch to arrange another time."
        : ["Your admissions interview with the New Zealand College of Chiropractic.", input.link ? `Join on Zoom: ${input.link}` : null]
            .filter(Boolean)
            .join("\n\n"),
    }),
  };
}

/** "Thursday 3 December 2026 at 5:30 pm" in New Zealand time. */
export function formatInterviewTime(startMs: number) {
  const d = new Date(startMs);
  const date = d.toLocaleDateString("en-NZ", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Pacific/Auckland" });
  const time = d.toLocaleTimeString("en-NZ", { hour: "numeric", minute: "2-digit", timeZone: "Pacific/Auckland" });
  return `${date} at ${time}`;
}
