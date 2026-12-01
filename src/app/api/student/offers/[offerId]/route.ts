import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createTimelineEvent } from "@/lib/timeline";
import { notifyAdminsOfOfferResponse, sendInternationalDepositInstructions } from "@/lib/notifications";
import { logAudit } from "@/lib/audit";
import {
  isValidResponseOption,
  isValidSignature,
  OFFER_STATUS_FOR_OPTION,
  OFFER_STATUS_LABELS,
  OFFER_STATUS_VERB,
  DEFAULT_DEPOSIT_AMOUNT,
} from "@/lib/offers";

/** The student submits their signed offer response form. */
export async function POST(req: Request, { params }: { params: Promise<{ offerId: string }> }) {
  const { offerId } = await params;
  const session = await auth();
  if (!session?.user || session.user.role !== "STUDENT") {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const application = await prisma.application.findUnique({
    where: { studentId: session.user.id },
    select: { id: true, category: true, depositStatus: true, intakeYear: { select: { year: true } } },
  });
  if (!application) return Response.json({ error: "Not found" }, { status: 404 });

  const offer = await prisma.offer.findFirst({ where: { id: offerId, applicationId: application.id } });
  if (!offer) return Response.json({ error: "Not found" }, { status: 404 });
  if (offer.responseStatus !== "PENDING") {
    return Response.json({ error: "This offer has already been responded to." }, { status: 400 });
  }

  const body = await req.json().catch(() => ({}));
  const category = offer.formCategory ?? application.category;
  const option = body.option;
  const signedName = typeof body.signedName === "string" ? body.signedName.trim() : "";
  const signedEmail = typeof body.signedEmail === "string" ? body.signedEmail.trim() : "";
  const depositAcknowledged = body.depositAcknowledged === true;

  if (!isValidResponseOption(category, option)) {
    return Response.json({ error: "Choose one of the response options." }, { status: 400 });
  }
  if (!signedName || signedName.length > 200) {
    return Response.json({ error: "Enter your full name for your digital signature." }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(signedEmail) || signedEmail.length > 320) {
    return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (!isValidSignature(body.signature)) {
    return Response.json({ error: "Sign the form before submitting." }, { status: 400 });
  }
  const accepting = option === "ACCEPT";
  if (accepting && !depositAcknowledged) {
    return Response.json({ error: "Confirm you've paid your enrolment deposit (Part B)." }, { status: 400 });
  }

  const status = OFFER_STATUS_FOR_OPTION[option];
  const now = new Date();

  // Only the first submission wins if the form is sent twice.
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.offer.updateMany({
      where: { id: offerId, responseStatus: "PENDING" },
      data: {
        responseStatus: status,
        respondedAt: now,
        signedName,
        signedEmail,
        signatureImage: body.signature,
        depositAcknowledged: accepting && depositAcknowledged,
      },
    });
    if (result.count === 0) return false;

    // Accepting: the deposit now waits for staff to confirm it has arrived.
    if (accepting && application.depositStatus !== "PAID") {
      await tx.application.update({
        where: { id: application.id },
        data: {
          depositStatus: "PENDING_REVIEW",
          depositMethod: category === "DOMESTIC" ? "CREDIT_CARD" : "BANK_TRANSFER",
        },
      });
    }
    return true;
  });
  if (!updated) {
    return Response.json({ error: "This offer has already been responded to." }, { status: 400 });
  }

  await createTimelineEvent({
    applicationId: application.id,
    eventType: accepting ? "OFFER_ACCEPTED" : "OFFER_DECLINED",
    title: accepting ? "Offer accepted — deposit awaiting confirmation" : `Offer response: ${OFFER_STATUS_LABELS[status]}`,
    description: `Signed by ${signedName}.`,
    createdById: session.user.id,
  });

  await notifyAdminsOfOfferResponse(application.id, offer.type, OFFER_STATUS_VERB[status]);

  if (accepting && category === "INTERNATIONAL") {
    await sendInternationalDepositInstructions(
      application.id,
      signedEmail,
      offer.depositAmount ?? DEFAULT_DEPOSIT_AMOUNT.INTERNATIONAL,
      offer.academicYear ?? application.intakeYear.year
    );
  }

  await logAudit({
    applicationId: application.id,
    objectType: "Offer",
    objectId: offerId,
    action: "UPDATE",
    actionDetail: `Student signed offer response: ${OFFER_STATUS_LABELS[status]}`,
    userId: session.user.id,
  });

  return Response.json({ success: true, status });
}
