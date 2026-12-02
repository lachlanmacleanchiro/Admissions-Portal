import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { permissionGuard } from "@/lib/permissions";
import { createTimelineEvent } from "@/lib/timeline";
import { logAudit } from "@/lib/audit";
import { sendEmail } from "@/lib/email";
import { renderMarkdown } from "@/lib/markdown";
import { interviewStartMs } from "@/lib/ics";
import { formatInterviewTime, interviewIcsAttachment, interviewIcsUid } from "@/lib/interviewInvite";
import { NextResponse } from "next/server";

/**
 * Cancels an interview invite: emails the applicant, with a calendar cancellation
 * that removes the event from their calendar, and marks the invite cancelled.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string; sendId: string }> }) {
  const { id, sendId } = await params;
  const session = await auth();
  const guard = permissionGuard(session, "SEND_MESSAGES");
  if (guard) return guard;

  const send = await prisma.documentSend.findFirst({
    where: { id: sendId, applicationId: id },
    select: {
      id: true,
      icsUid: true,
      cancelledAt: true,
      fieldValues: true,
      application: {
        select: {
          preferredFirstName: true,
          student: { select: { email: true, firstName: true, lastName: true } },
        },
      },
    },
  });
  if (!send) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (send.cancelledAt) return NextResponse.json({ error: "This interview has already been cancelled." }, { status: 400 });

  const student = send.application.student;
  const fieldValues = (send.fieldValues as Record<string, string> | null) ?? null;
  const startMs = interviewStartMs(fieldValues, null);
  const uid = send.icsUid ?? (startMs != null ? interviewIcsUid(id, startMs) : null);
  const name = send.application.preferredFirstName?.trim() || student.firstName;
  const when = startMs != null ? ` on **${formatInterviewTime(startMs)}**` : "";

  const body = `Kia ora ${name},

Your admissions interview with the New Zealand College of Chiropractic${when} has been cancelled.${uid && startMs != null ? " The calendar invite has been cancelled too." : ""}

We'll be in touch to arrange another time. If you have any questions, send us a message through the Applicant Portal.

Ngā mihi,
NZCC Admissions`;

  try {
    await sendEmail({
      to: student.email,
      subject: "Your NZCC interview has been cancelled",
      bodyHtml: renderMarkdown(body),
      attachments:
        uid && startMs != null
          ? [
              await interviewIcsAttachment({
                uid,
                startMs,
                link: fieldValues?.zoomLink ?? null,
                location: fieldValues?.location ?? null,
                student: { name: `${student.firstName} ${student.lastName}`, email: student.email },
                cancel: true,
              }),
            ]
          : undefined,
    });
  } catch (err) {
    console.error("Interview cancellation email failed", err);
    return NextResponse.json(
      { error: "The cancellation email couldn't be sent, so the interview is still booked. Try again or check the email settings." },
      { status: 502 }
    );
  }

  await prisma.documentSend.update({
    where: { id: send.id },
    data: { cancelledAt: new Date(), cancelledById: session!.user.id },
  });

  await createTimelineEvent({
    applicationId: id,
    eventType: "DOCUMENT_SENT",
    title: "Interview cancelled",
    description: `Cancellation emailed to ${student.email}.`,
    isVisibleToStudent: true,
    createdById: session!.user.id,
  });

  await logAudit({
    applicationId: id,
    objectType: "DocumentSend",
    objectId: send.id,
    action: "UPDATE",
    actionDetail: `Cancelled interview${startMs != null ? ` on ${formatInterviewTime(startMs)}` : ""} and emailed ${student.email}`,
    userId: session!.user.id,
  });

  return NextResponse.json({ success: true });
}
