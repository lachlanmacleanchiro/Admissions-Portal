import { test } from "node:test";
import assert from "node:assert/strict";
import { buildIcs, findDateInText, findZoomLink, interviewStartMs, nzDateTimeToUtcMs } from "./ics";

test("NZ wall time converts to UTC across daylight saving", () => {
  // October: NZDT (UTC+13). 10:30 am NZ = 21:30 UTC the day before.
  assert.equal(new Date(nzDateTimeToUtcMs("2026-10-14", "10:30")!).toISOString(), "2026-10-13T21:30:00.000Z");
  // June: NZST (UTC+12).
  assert.equal(new Date(nzDateTimeToUtcMs("2026-06-10", "09:00")!).toISOString(), "2026-06-09T21:00:00.000Z");
  assert.equal(nzDateTimeToUtcMs("14/10/2026", "10:30"), null);
});

test("interview start prefers the values staff entered, then the interview review", () => {
  assert.equal(interviewStartMs({ interviewDate: "2026-06-10", interviewTime: "09:00" }, "2030-01-01T00:00:00.000Z"), Date.parse("2026-06-09T21:00:00.000Z"));
  assert.equal(interviewStartMs(null, "2026-06-09T21:00:00.000Z"), Date.parse("2026-06-09T21:00:00.000Z"));
  assert.equal(interviewStartMs({}, null), null);
});

test("finds the interview date in sent text", () => {
  assert.equal(findDateInText("Kia Ora\n\n**Thursday, 3 December 2026 at 5:30 pm via Zoom**"), "2026-12-03");
  assert.equal(findDateInText("Tuesday 14 October 2026 at 10:30 am"), "2026-10-14");
  assert.equal(findDateInText("No date here"), null);
});

test("finds a Zoom link in sent text", () => {
  assert.equal(findZoomLink("Join here: https://us02web.zoom.us/j/123456?pwd=abc\n\nThanks"), "https://us02web.zoom.us/j/123456?pwd=abc");
  assert.equal(findZoomLink("No link"), null);
});

test("builds a valid calendar event in UTC with escaped text", () => {
  const ics = buildIcs({
    uid: "x@nzcc",
    title: "NZCC interview: Emma, Johnson",
    startMs: Date.parse("2026-10-13T21:30:00.000Z"),
    url: "https://zoom.us/j/1",
    description: "Line one\n\nLine two",
  });
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /DTSTART:20261013T213000Z\r\n/);
  assert.match(ics, /DTEND:20261013T223000Z\r\n/);
  assert.match(ics, /SUMMARY:NZCC interview: Emma\\, Johnson\r\n/);
  assert.match(ics, /DESCRIPTION:Line one\\n\\nLine two\r\n/);
  for (const line of ics.split("\r\n")) assert.ok(line.length <= 75, line);
});

test("a cancellation reuses the invite's uid with a higher sequence", () => {
  const base = { uid: "interview-1@nzcc", title: "NZCC admissions interview", startMs: Date.parse("2026-12-03T04:30:00.000Z"), organizer: { name: "NZCC Admissions", email: "admissions@example.com" }, attendee: { name: "Emma Johnson", email: "emma@example.com" } };
  const invite = buildIcs({ ...base, method: "REQUEST" });
  const cancel = buildIcs({ ...base, method: "CANCEL", sequence: 1 });
  assert.match(invite, /METHOD:REQUEST\r\n/);
  assert.match(invite, /SEQUENCE:0\r\n/);
  assert.match(invite, /ORGANIZER;CN=NZCC Admissions:mailto:admissions@example\.com/);
  assert.match(cancel, /METHOD:CANCEL\r\n/);
  assert.match(cancel, /SEQUENCE:1\r\n/);
  assert.match(cancel, /STATUS:CANCELLED\r\n/);
  assert.match(cancel, /UID:interview-1@nzcc\r\n/);
  assert.doesNotMatch(cancel, /VALARM/);
});
