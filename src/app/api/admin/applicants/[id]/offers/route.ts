import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { permissionGuard } from "@/lib/permissions";
import { createTimelineEvent } from "@/lib/timeline";
import { notifyStudentOfOffer } from "@/lib/notifications";
import { logAudit } from "@/lib/audit";
import { DEFAULT_DEPOSIT_AMOUNT } from "@/lib/offers";
import { getDepositPaymentLink } from "@/lib/paymentSettings";
import { buildOfferLetter } from "@/lib/offerLetterServer";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  const guard = permissionGuard(session, "VIEW_APPLICANTS");
  if (guard) return guard;

  const offers = await prisma.offer.findMany({
    where: { applicationId: id },
    include: { conditions: { include: { evidenceDocuments: true } }, issuedBy: { select: { firstName: true, lastName: true } } },
    orderBy: { issuedAt: "desc" },
  });

  return NextResponse.json({ offers });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  const guard = permissionGuard(session, "ADVANCE_APPLICATION_STAGE");
  if (guard) return guard;

  const body = await req.json();
  const type: string = body.type;
  const acceptanceDeadline: string | null = body.acceptanceDeadline ?? null;
  const offerLetterReference: string | null = body.offerLetterReference ?? null;
  const notes: string | null = typeof body.notes === "string" && body.notes.trim() ? body.notes.trim().slice(0, 5000) : null;
  const notifyStudent: boolean = body.notifyStudent ?? true;
  const conditions: { conditionText: string; isStandard?: boolean }[] = Array.isArray(body.conditions)
    ? body.conditions
    : [];

  if (type !== "CONDITIONAL" && type !== "UNCONDITIONAL") {
    return NextResponse.json({ error: "Invalid offer type" }, { status: 400 });
  }
  if (type === "CONDITIONAL" && conditions.length === 0 && !notes) {
    return NextResponse.json({ error: "Conditional offers need at least one condition or notes describing them." }, { status: 400 });
  }

  const application = await prisma.application.findUnique({
    where: { id },
    select: { id: true, currentStage: true, category: true, intakeYear: { select: { year: true } } },
  });
  if (!application) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Response form settings. The form (options + payment method) follows the student's category.
  const formCategory = application.category;
  const academicYear = body.academicYear == null || body.academicYear === "" ? application.intakeYear.year : Number(body.academicYear);
  if (!Number.isInteger(academicYear) || academicYear < 2000 || academicYear > 2100) {
    return NextResponse.json({ error: "Enter a valid academic year." }, { status: 400 });
  }
  const depositAmount =
    body.depositAmount == null || body.depositAmount === "" ? DEFAULT_DEPOSIT_AMOUNT[formCategory] : Number(body.depositAmount);
  if (!Number.isInteger(depositAmount) || depositAmount < 0 || depositAmount > 100000) {
    return NextResponse.json({ error: "Enter the deposit as a whole number of dollars." }, { status: 400 });
  }
  // Domestic students pay by card through the link in Settings → General; the offer form reads it live.
  if (formCategory === "DOMESTIC" && !(await getDepositPaymentLink())) {
    return NextResponse.json(
      { error: "Set the deposit card payment link in Settings → General before sending a domestic offer." },
      { status: 400 }
    );
  }

  const targetStage = type === "CONDITIONAL" ? "OFFER_CONDITIONAL" : "OFFER_UNCONDITIONAL";
  const shouldAdvanceStage = application.currentStage !== targetStage;

  // A new offer replaces any earlier one still waiting on the student.
  const [, offer] = await prisma.$transaction([
    prisma.offer.updateMany({ where: { applicationId: id, responseStatus: "PENDING" }, data: { responseStatus: "EXPIRED" } }),
    prisma.offer.create({
      data: {
        applicationId: id,
        type,
        issuedById: session!.user.id,
        acceptanceDeadline: acceptanceDeadline ? new Date(acceptanceDeadline) : null,
        offerLetterReference,
        notes,
        formCategory,
        academicYear,
        depositAmount,
        conditions: {
          create: conditions.map((c) => ({
            conditionText: c.conditionText,
            isStandard: c.isStandard ?? true,
          })),
        },
      },
      include: { conditions: true },
    }),
    ...(shouldAdvanceStage
      ? [
          prisma.application.update({ where: { id }, data: { currentStage: targetStage } }),
          prisma.applicationStageHistory.create({
            data: {
              applicationId: id,
              fromStage: application.currentStage,
              toStage: targetStage,
              advancedById: session!.user.id,
              notes: "Automatically advanced: offer issued.",
            },
          }),
        ]
      : []),
  ]);

  // The offer letter, filled from the template in Settings → Document Templates and kept as sent.
  const issuer = await prisma.user.findUnique({ where: { id: session!.user.id }, select: { firstName: true, lastName: true } });
  const letter = await buildOfferLetter({
    applicationId: id,
    staff: issuer ?? { firstName: "", lastName: "" },
    type,
    category: formCategory,
    academicYear,
    depositAmount,
    acceptanceDeadline: offer.acceptanceDeadline,
    conditions: offer.conditions.map((c) => c.conditionText),
    notes,
  }).catch((err) => {
    console.error("Offer letter build failed", err);
    return null;
  });
  if (letter) {
    await prisma.offer.update({ where: { id: offer.id }, data: { letterTitle: letter.title, letterMarkdown: letter.markdown } });
  }

  await createTimelineEvent({
    applicationId: id,
    eventType: "OFFER_ISSUED",
    title: `${type === "CONDITIONAL" ? "Conditional" : "Unconditional"} offer issued`,
    description: notes ?? undefined,
    createdById: session!.user.id,
  });

  if (notifyStudent) await notifyStudentOfOffer(id, offer.type, offer.acceptanceDeadline, offer.academicYear);

  await logAudit({
    applicationId: id,
    objectType: "Offer",
    objectId: offer.id,
    action: "CREATE",
    actionDetail: `${type === "CONDITIONAL" ? "Conditional" : "Unconditional"} offer issued`,
    userId: session!.user.id,
  });

  return NextResponse.json({ success: true, offer });
}
