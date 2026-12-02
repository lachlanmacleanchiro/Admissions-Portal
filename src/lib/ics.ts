/**
 * Minimal iCalendar (.ics) builder for interview invites. Times are written in
 * UTC so every calendar app places them correctly, whatever the viewer's zone.
 */

const NZ_TIME_ZONE = "Pacific/Auckland";

/** Minutes New Zealand is ahead of UTC at a given instant (+720 or +780 with daylight saving). */
function nzOffsetMinutes(utcMs: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: NZ_TIME_ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - utcMs) / 60000);
}

/** A New Zealand wall-clock date ("2026-10-14") and time ("10:30") as a UTC timestamp. */
export function nzDateTimeToUtcMs(date: string, time: string): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  const t = /^(\d{2}):(\d{2})$/.exec(time.trim());
  if (!d || !t) return null;
  const wall = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]), Number(t[2]));
  // Two passes so times near a daylight-saving change land on the right offset.
  let utc = wall - nzOffsetMinutes(wall) * 60000;
  utc = wall - nzOffsetMinutes(utc) * 60000;
  return utc;
}

/**
 * When the interview starts: the date and time staff entered when sending,
 * otherwise the date on the interview review.
 */
export function interviewStartMs(fieldValues: Record<string, string> | null | undefined, reviewIso: string | null | undefined): number | null {
  if (fieldValues?.interviewDate && fieldValues?.interviewTime) {
    const ms = nzDateTimeToUtcMs(fieldValues.interviewDate, fieldValues.interviewTime);
    if (ms != null) return ms;
  }
  if (reviewIso) {
    const ms = Date.parse(reviewIso);
    if (!Number.isNaN(ms)) return ms;
  }
  return null;
}

/** The first Zoom link in some text, e.g. an email that was already sent. */
export function findZoomLink(text: string | null | undefined): string | null {
  const match = /https:\/\/[\w.-]*zoom\.us\/[^\s)<>"*\]]+/i.exec(text ?? "");
  return match ? match[0] : null;
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** The first written date ("3 December 2026") in some text, as "2026-12-03". */
export function findDateInText(text: string | null | undefined): string | null {
  const match = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/i.exec(text ?? "");
  if (!match) return null;
  const month = MONTHS.indexOf(match[2].toLowerCase()) + 1;
  return `${match[3]}-${String(month).padStart(2, "0")}-${match[1].padStart(2, "0")}`;
}

function utcStamp(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function escapeText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Lines longer than 75 octets are folded, as the iCalendar spec requires. */
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = " " + rest.slice(74);
  }
  out.push(rest);
  return out.join("\r\n");
}

export interface IcsEvent {
  uid: string;
  title: string;
  startMs: number;
  durationMinutes?: number;
  location?: string | null;
  url?: string | null;
  description?: string | null;
  /**
   * PUBLISH: a plain event to add. REQUEST: a meeting invite (needs an organizer),
   * which calendars update when a CANCEL with the same uid arrives later.
   */
  method?: "PUBLISH" | "REQUEST" | "CANCEL";
  /** Bumped for each change to the same event; a cancellation must be higher than the invite. */
  sequence?: number;
  organizer?: { name: string; email: string } | null;
  attendee?: { name: string; email: string } | null;
}

function person(p: { name: string; email: string }) {
  return `CN=${p.name.replace(/[";:,]/g, " ").trim()}:mailto:${p.email}`;
}

export function buildIcs(event: IcsEvent): string {
  const end = event.startMs + (event.durationMinutes ?? 60) * 60000;
  const method = event.method ?? "PUBLISH";
  const cancelled = method === "CANCEL";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//NZCC//Admissions Portal//EN",
    "CALSCALE:GREGORIAN",
    `METHOD:${method}`,
    "BEGIN:VEVENT",
    `UID:${event.uid}`,
    `DTSTAMP:${utcStamp(Date.now())}`,
    `DTSTART:${utcStamp(event.startMs)}`,
    `DTEND:${utcStamp(end)}`,
    `SEQUENCE:${event.sequence ?? 0}`,
    `STATUS:${cancelled ? "CANCELLED" : "CONFIRMED"}`,
    `SUMMARY:${escapeText(cancelled ? `Cancelled: ${event.title}` : event.title)}`,
    ...(event.organizer ? [`ORGANIZER;${person(event.organizer)}`] : []),
    ...(event.attendee
      ? [`ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=${cancelled ? "DECLINED" : "NEEDS-ACTION"};RSVP=FALSE;${person(event.attendee)}`]
      : []),
    ...(event.location ? [`LOCATION:${escapeText(event.location)}`] : []),
    ...(event.url ? [`URL:${event.url}`] : []),
    ...(event.description ? [`DESCRIPTION:${escapeText(event.description)}`] : []),
    ...(cancelled ? [] : ["BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Interview reminder", "TRIGGER:-PT30M", "END:VALARM"]),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
