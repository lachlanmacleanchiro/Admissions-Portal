import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { permissionGuard } from "@/lib/permissions";
import { createTimelineEvent } from "@/lib/timeline";
import { logAudit } from "@/lib/audit";
import { sendEmail, buildAppUrl } from "@/lib/email";
import { renderMarkdown } from "@/lib/markdown";
import { findUnresolvedVariables } from "@/lib/documentTemplates";
import { buildIcs, findZoomLink, interviewStartMs } from "@/lib/ics";
import { NextRequest, NextResponse } from "next/server";

// Sends a staff-reviewed document to the applicant. Nothing in the stage flow
// calls this — documents only go out when a staff member presses Send.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  const guard = permissionGuard(session, "SEND_MESSAGES");
  if (guard) return guard;

  const { templateId, subject, bodyMarkdown, editorSubject, editorBody, fieldValues } = await req.json();
  // Only plain string values are kept; they're shown back to staff on the next send.
  const savedFields =
    fieldValues && typeof fieldValues === "object"
      ? Object.fromEntries(
          Object.entries(fieldValues)
            .filter(([k, v]) => /^\w{1,64}$/.test(k) && typeof v === "string" && v.trim())
            .map(([k, v]) => [k, String(v).trim().slice(0, 500)])
        )
      : null;
  if (!subject?.trim() || !bodyMarkdown?.trim()) {
    return NextResponse.json({ error: "Subject and body are required." }, { status: 400 });
  }

  const unresolved = findUnresolvedVariables(subject, bodyMarkdown);
  if (unresolved.length > 0) {
    return NextResponse.json(
      { error: `Fill in every field before sending: ${unresolved.map((v) => `{{${v}}}`).join(", ")}` },
      { status: 400 }
    );
  }

  const application = await prisma.application.findUnique({
    where: { id },
    select: {
      id: true,
      currentStage: true,
      student: { select: { email: true } },
      interviewReview: { select: { interviewDate: true } },
    },
  });
  if (!application) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const template = templateId
    ? await prisma.documentTemplate.findUnique({ where: { id: templateId }, select: { id: true, name: true } })
    : null;
  if (templateId && !template) {
    return NextResponse.json({ error: "This template no longer exists." }, { status: 404 });
  }

  // Interview invites carry a calendar invite (.ics) the applicant can add in one tap.
  const isInterviewEmail =
    !!savedFields?.interviewDate ||
    (typeof editorBody === "string" && /\{\{\s*interview(Date|Time)\s*\}\}/.test(editorBody));
  const startMs = isInterviewEmail
    ? interviewStartMs(savedFields, application.interviewReview?.interviewDate?.toISOString() ?? null)
    : null;
  const meetingLink = savedFields?.zoomLink ?? findZoomLink(bodyMarkdown);
  const attachments =
    startMs != null
      ? [
          {
            filename: "NZCC-interview.ics",
            contentType: "text/calendar; charset=utf-8; method=PUBLISH",
            content: buildIcs({
              uid: `interview-${id}-${startMs}@nzcc-admissions`,
              title: "NZCC admissions interview",
              startMs,
              location: meetingLink ?? savedFields?.location ?? null,
              url: meetingLink,
              description: [
                "Your admissions interview with the New Zealand College of Chiropractic.",
                meetingLink ? `Join on Zoom: ${meetingLink}` : null,
              ]
                .filter(Boolean)
                .join("\n\n"),
            }),
          },
        ]
      : undefined;

  try {
    await sendEmail({
      to: application.student.email,
      subject: subject.trim(),
      bodyHtml: renderMarkdown(bodyMarkdown, { absoluteBase: buildAppUrl("/") }),
      attachments,
      footerNote: "Sent by the NZCC Admissions team. If you have any questions, please reply via the Messages page of the Applicant Portal.",
    });
  } catch (err) {
    console.error("Document send failed", err);
    return NextResponse.json(
      { error: "The email couldn't be sent. Nothing was recorded — please try again or check the email settings." },
      { status: 502 }
    );
  }

  const send = await prisma.documentSend.create({
    data: {
      applicationId: id,
      templateId: template?.id ?? null,
      stageKey: application.currentStage,
      subject: subject.trim(),
      bodyMarkdown,
      editorSubject: typeof editorSubject === "string" ? editorSubject.slice(0, 500) : null,
      editorBody: typeof editorBody === "string" ? editorBody.slice(0, 20000) : null,
      fieldValues: savedFields && Object.keys(savedFields).length > 0 ? savedFields : undefined,
      sentToEmail: application.student.email,
      sentById: session!.user.id,
    },
  });

  await createTimelineEvent({
    applicationId: id,
    eventType: "DOCUMENT_SENT",
    title: `Email sent: ${subject.trim()}`,
    description: `Sent to ${application.student.email}.`,
    isVisibleToStudent: true,
    createdById: session!.user.id,
  });

  await logAudit({
    applicationId: id,
    objectType: "DocumentSend",
    objectId: send.id,
    action: "CREATE",
    actionDetail: `Sent document "${template?.name ?? subject.trim()}" to ${application.student.email}`,
    userId: session!.user.id,
  });

  return NextResponse.json({ success: true, send }, { status: 201 });
}
