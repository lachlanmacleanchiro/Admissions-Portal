import "server-only";
import { prisma } from "@/lib/prisma";
import { buildAutoVariableValues } from "@/lib/documentTemplateValues";
import { formatNzd } from "@/lib/offers";
import { DEFAULT_OFFER_LETTER, OFFER_LETTER_KEY, fillOfferLetter, offerConditionsMarkdown } from "@/lib/offerLetter";

/** The editable offer letter template, created with the default wording the first time it's needed. */
export async function getOfferLetterTemplate() {
  const existing = await prisma.documentTemplate.findUnique({ where: { systemKey: OFFER_LETTER_KEY } });
  if (existing) return existing;
  return prisma.documentTemplate.upsert({
    where: { systemKey: OFFER_LETTER_KEY },
    update: {},
    create: { ...DEFAULT_OFFER_LETTER, systemKey: OFFER_LETTER_KEY, stageKey: "OFFER_UNCONDITIONAL", sortOrder: -1 },
  });
}

/** Fills the offer letter for one applicant and offer, ready to store with the offer. */
export async function buildOfferLetter(input: {
  applicationId: string;
  staff: { firstName: string; lastName: string };
  type: "CONDITIONAL" | "UNCONDITIONAL";
  category: "DOMESTIC" | "INTERNATIONAL";
  academicYear: number;
  depositAmount: number;
  acceptanceDeadline: Date | null;
  conditions: string[];
  notes: string | null;
}): Promise<{ title: string; markdown: string } | null> {
  const [template, auto] = await Promise.all([getOfferLetterTemplate(), buildAutoVariableValues(input.applicationId, input.staff)]);
  if (!auto) return null;

  const values: Record<string, string> = {
    ...auto,
    offerType: input.type === "CONDITIONAL" ? "a conditional" : "an unconditional",
    academicYear: String(input.academicYear),
    depositAmount: formatNzd(input.depositAmount),
    respondBy: input.acceptanceDeadline
      ? input.acceptanceDeadline.toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric", timeZone: "Pacific/Auckland" })
      : "as soon as possible",
    conditions: offerConditionsMarkdown(input.type, input.conditions, input.notes),
    paymentMethod:
      input.category === "DOMESTIC"
        ? "by card, using the link on the offer form"
        : "by international wire transfer, using your full name as the payment reference (the bank details are on the offer form)",
  };

  return {
    title: fillOfferLetter(template.subject, values),
    markdown: fillOfferLetter(template.bodyMarkdown, values),
  };
}
