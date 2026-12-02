import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { permissionGuard } from "@/lib/permissions";
import { buildContentDisposition } from "@/lib/contentDisposition";
import { buildOfferPdf } from "@/lib/offerPdf";
import { buildOfferLetter } from "@/lib/offerLetterServer";
import {
  DEFAULT_DEPOSIT_AMOUNT,
  OFFER_STATUS_LABELS,
  formatNzd,
  offerResponseOptions,
  optionForStatus,
} from "@/lib/offers";

function longDate(date: Date) {
  return date.toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric", timeZone: "Pacific/Auckland" });
}

const CONDITION_LABELS = { PENDING: "Pending", SATISFIED: "Met", WAIVED: "Waived" } as const;

/** Downloads the offer letter and the student's signed response as a PDF, once they've replied. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; offerId: string }> }) {
  const { id, offerId } = await params;
  const session = await auth();
  const guard = permissionGuard(session, "VIEW_APPLICANTS");
  if (guard) return guard;

  const offer = await prisma.offer.findFirst({
    where: { id: offerId, applicationId: id },
    include: {
      conditions: { orderBy: { createdAt: "asc" }, select: { conditionText: true, status: true } },
      issuedBy: { select: { firstName: true, lastName: true } },
      application: {
        select: {
          category: true,
          intakeYear: { select: { year: true } },
          student: { select: { firstName: true, lastName: true } },
        },
      },
    },
  });
  if (!offer) return Response.json({ error: "Not found" }, { status: 404 });
  if (!offer.respondedAt || offer.responseStatus === "PENDING") {
    return Response.json({ error: "The student hasn't responded to this offer yet." }, { status: 400 });
  }

  const app = offer.application;
  const category = offer.formCategory ?? app.category;
  const academicYear = offer.academicYear ?? app.intakeYear.year;
  const depositAmount = offer.depositAmount ?? DEFAULT_DEPOSIT_AMOUNT[category];

  // Offers sent before letters were stored get a letter built from the current template.
  let title = offer.letterTitle;
  let markdown = offer.letterMarkdown;
  if (!markdown) {
    const built = await buildOfferLetter({
      applicationId: id,
      staff: offer.issuedBy,
      type: offer.type,
      category,
      academicYear,
      depositAmount,
      acceptanceDeadline: offer.acceptanceDeadline,
      conditions: offer.conditions.map((c) => c.conditionText),
      notes: offer.notes,
    });
    title = built?.title ?? null;
    markdown = built?.markdown ?? "";
  }

  const chosen = optionForStatus(offer.responseStatus);
  const chosenLabel = offerResponseOptions(category, academicYear).find((o) => o.value === chosen)?.label ?? null;
  const studentName = `${app.student.firstName} ${app.student.lastName}`;

  const pdf = await buildOfferPdf({
    title: title || "Offer of a place",
    letterMarkdown: markdown,
    generatedFor: studentName,
    response: {
      statusLabel: OFFER_STATUS_LABELS[offer.responseStatus],
      chosenOption: chosenLabel,
      signedName: offer.signedName,
      signedEmail: offer.signedEmail,
      signedOn: longDate(offer.respondedAt),
      partB:
        offer.responseStatus === "ACCEPTED"
          ? offer.depositAcknowledged
            ? `Student confirmed they paid the ${formatNzd(depositAmount)} enrolment deposit by ${category === "DOMESTIC" ? "card" : "wire transfer"}.`
            : "Not confirmed"
          : null,
      signatureImage: offer.signatureImage,
      conditions: offer.conditions.map((c) => ({ text: c.conditionText, status: CONDITION_LABELS[c.status] })),
    },
  });

  const filename = `NZCC offer - ${studentName} - ${academicYear}.pdf`.replace(/[\\/:*?"<>|]/g, "");
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": buildContentDisposition(filename, "application/pdf").replace(/^inline/, "attachment"),
      "Cache-Control": "private, no-store",
    },
  });
}
