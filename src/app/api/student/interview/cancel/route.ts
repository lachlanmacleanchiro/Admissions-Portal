import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { createTimelineEvent } from "@/lib/timeline";
import { sendEmail, buildAppUrl } from "@/lib/email";
import { renderMarkdown } from "@/lib/markdown";
import { buildIcs } from "@/lib/ics";
import { getLiveInterview } from "@/lib/liveInterview";
import { formatInterviewTime, interviewIcsAttachment, interviewIcsUid } from "@/lib/interviewInvite";

/**
 * The applicant cancels their interview ("Can't make it?" → Cancel meeting).
 * Cancels their calendar invite and the staff member's calendar event, and
 * marks the interview cancelled by the student.
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user || session.user.role !== "STUDENT") {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const application = await prisma.application.findUnique({
    where: { studentId: session.user.id },
    select: { id: true, student: { select: { email: true, firstName: true, lastName: true } } },
  });
  if (!application) return Response.json({ error: "Not found" }, { status: 404 });

  const { sendId } = await req.json().catch(() => ({}));
  const live = await getLiveInterview(application.id);
  if (!live || live.sendId !== sendId) {
    return Response.json({ error: "This interview has already been cancelled or has passed." }, { status: 400 });
  }

  const send = await prisma.documentSend.findUnique({
    where: { id: live.sendId },
    select: { id: true, icsUid: true, sentBy: { select: { email: true, firstName: true } } },
  });
  if (!send) return Response.json({ error: "Not found" }, { status: 404 });

  // Atomic, so a double click can't cancel twice.
  const updated = await prisma.documentSend.updateMany({
    where: { id: send.id, cancelledAt: null },
    data: { cancelledAt: new Date(), cancelledById: session.user.id, cancelledByStudent: true },
  });
  if (updated.count === 0) return Response.json({ error: "This interview has already been cancelled." }, { status: 400 });

  const student = application.student;
  const studentName = `${student.firstName} ${student.lastName}`;
  const when = formatInterviewTime(live.startMs);

  // Applicant: confirmation, with a calendar cancellation for their invite.
  await sendEmail({
    to: student.email,
    subject: "You've cancelled your NZCC interview",
    bodyHtml: renderMarkdown(`Kia ora ${student.firstName},

You've cancelled your admissions interview on **${when}**. The calendar invite has been cancelled too.

If you'd like to talk about your situation, email the admissions team at admissions.assist@nzchiro.co.nz.

Ngā mihi,
NZCC Admissions`),
    attachments: [
      await interviewIcsAttachment({
        uid: send.icsUid ?? interviewIcsUid(application.id, live.startMs),
        startMs: live.startMs,
        link: live.zoomLink,
        location: live.location,
        student: { name: studentName, email: student.email },
        cancel: true,
      }),
    ],
  }).catch((err) => console.error("Student interview cancellation email failed", err));

  // Staff member who sent the invite: cancels the event they added with "Add to calendar".
  await sendEmail({
    to: send.sentBy.email,
    subject: `Interview cancelled by ${studentName}`,
    bodyHtml: renderMarkdown(`Kia ora ${send.sentBy.firstName},

**${studentName}** has cancelled their interview on **${when}** from the applicant portal.

The attached calendar cancellation removes the event from your calendar.

[Open ${student.firstName}'s application](${buildAppUrl(`/admin/applicants/${application.id}`)})`),
    attachments: [
      {
        filename: "Cancelled interview.ics",
        contentType: "text/calendar; charset=utf-8; method=CANCEL",
        content: buildIcs({
          uid: `staff-interview-${send.id}@nzcc-admissions`,
          title: `NZCC interview: ${studentName}`,
          startMs: live.startMs,
          method: "CANCEL",
          sequence: 1,
          url: live.zoomLink,
          description: `${studentName} cancelled this interview from the applicant portal.`,
        }),
      },
    ],
  }).catch((err) => console.error("Staff interview cancellation email failed", err));

  await createTimelineEvent({
    applicationId: application.id,
    eventType: "DOCUMENT_SENT",
    title: "Interview cancelled by the applicant",
    description: `Was booked for ${when}.`,
    isVisibleToStudent: true,
    createdById: session.user.id,
  });

  await logAudit({
    applicationId: application.id,
    objectType: "DocumentSend",
    objectId: send.id,
    action: "UPDATE",
    actionDetail: `Applicant cancelled their interview on ${when}`,
    userId: session.user.id,
  });

  return Response.json({ success: true });
}
