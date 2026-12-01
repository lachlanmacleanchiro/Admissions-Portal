/**
 * The enrolment offer response form: the options a student can pick, what
 * each one means for the offer's status, and how deposits are paid.
 *
 * Domestic students get four options and pay their deposit by card through
 * a payment link. International students get three options and pay by wire
 * transfer to the bank account below.
 */

export type OfferFormCategory = "DOMESTIC" | "INTERNATIONAL";
export type OfferResponseOption = "ACCEPT" | "DECLINE" | "RECONSIDER" | "REAPPLY";
export type OfferStatus = "PENDING" | "ACCEPTED" | "DECLINED" | "DEFERRED" | "SOFT_DECLINED" | "EXPIRED";

export const DEFAULT_DEPOSIT_AMOUNT: Record<OfferFormCategory, number> = {
  DOMESTIC: 500,
  INTERNATIONAL: 1000,
};

/** Wire transfer details for international deposits. */
export const INTERNATIONAL_BANK_DETAILS: { label: string; value: string }[] = [
  { label: "Bank", value: "ASB Bank Limited" },
  { label: "Branch", value: "North Harbour Commercial Banking" },
  { label: "Branch address", value: "North Harbour Regional Centre, Auckland, New Zealand" },
  { label: "Branch postal address", value: "PO Box 35, Shortland Street, Auckland 1140, New Zealand" },
  { label: "Account name", value: "WMASL – New Zealand College of Chiropractic Student Fee Trust" },
  { label: "Account number", value: "12-3107-0048286-00" },
  { label: "SWIFT code", value: "ASBBNZ2AXXX" },
];

export const OFFER_STATUS_FOR_OPTION: Record<OfferResponseOption, Exclude<OfferStatus, "PENDING" | "EXPIRED">> = {
  ACCEPT: "ACCEPTED",
  DECLINE: "DECLINED",
  RECONSIDER: "DEFERRED",
  REAPPLY: "SOFT_DECLINED",
};

export const OFFER_STATUS_LABELS: Record<OfferStatus, string> = {
  PENDING: "Awaiting response",
  ACCEPTED: "Accepted",
  DECLINED: "Declined",
  DEFERRED: "Deferred",
  SOFT_DECLINED: "Soft declined",
  EXPIRED: "Expired",
};

export const OFFER_STATUS_BADGE: Record<OfferStatus, "gold" | "green" | "red" | "blue" | "purple" | "muted"> = {
  PENDING: "gold",
  ACCEPTED: "green",
  DECLINED: "red",
  DEFERRED: "blue",
  SOFT_DECLINED: "purple",
  EXPIRED: "muted",
};

/** Past-tense phrase for staff notification emails ("{student} has … their offer"). */
export const OFFER_STATUS_VERB: Record<Exclude<OfferStatus, "PENDING" | "EXPIRED">, string> = {
  ACCEPTED: "accepted",
  DECLINED: "declined",
  DEFERRED: "deferred (asked to be reconsidered for this year)",
  SOFT_DECLINED: "soft declined (plans to re-apply next year)",
};

export function formatNzd(amount: number): string {
  return `NZD $${amount.toLocaleString("en-NZ")}`;
}

export function offerFormTitle(category: OfferFormCategory, academicYear: number): string {
  return category === "DOMESTIC"
    ? `Domestic Student Enrolment Offer Acceptance Form – ${academicYear} Academic Year`
    : `International Student Enrolment Offer Response Form – ${academicYear} Academic Year`;
}

/** The response options shown on the form, in order. */
export function offerResponseOptions(
  category: OfferFormCategory,
  academicYear: number
): { value: OfferResponseOption; label: string }[] {
  const next = academicYear + 1;
  const accept = {
    value: "ACCEPT" as const,
    label: `I wish to accept this offer. I have completed Part B below (payment of enrolment deposit) to secure my place at the College for the ${academicYear} academic year. Please refer to Section 5.1 Enrolment Deposit and Refund Policy of the Student Handbook.`,
  };

  if (category === "DOMESTIC") {
    return [
      accept,
      { value: "DECLINE", label: "I wish to decline this offer; I have decided not to study at the New Zealand College of Chiropractic." },
      {
        value: "RECONSIDER",
        label: `I wish to decline this offer but would like to be re-considered for ${academicYear} enrolment at an upcoming Admissions Committee meeting, dependent on places available.`,
      },
      {
        value: "REAPPLY",
        label: `I wish to decline this offer and re-apply for the ${next} academic year. I am aware I may need to complete an interview and essay again.`,
      },
    ];
  }

  return [
    accept,
    { value: "DECLINE", label: "I wish to decline this offer. I have decided not to study at the New Zealand College of Chiropractic." },
    {
      value: "REAPPLY",
      label: `I wish to decline this offer and would like to apply for the ${next} academic year. I understand I will need to satisfy admissions requirements again in order to be considered for ${next}.`,
    },
  ];
}

export function isValidResponseOption(category: OfferFormCategory, value: unknown): value is OfferResponseOption {
  return offerResponseOptions(category, 2000).some((o) => o.value === value);
}

/** The option a submitted offer's status came from (for showing the student's answer back). */
export function optionForStatus(status: OfferStatus): OfferResponseOption | null {
  const entry = Object.entries(OFFER_STATUS_FOR_OPTION).find(([, s]) => s === status);
  return entry ? (entry[0] as OfferResponseOption) : null;
}

/** Signatures arrive as PNG data URLs from the signature pad; cap them so a bad client can't bloat the row. */
export const MAX_SIGNATURE_LENGTH = 500_000;

export function isValidSignature(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= MAX_SIGNATURE_LENGTH &&
    /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value)
  );
}

/** Accepts an https URL (returned normalised), "" (meaning clear it → null), or anything else (invalid → undefined). */
export function parsePaymentLink(value: unknown): string | null | undefined {
  if (typeof value !== "string") return undefined;
  const raw = value.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** International students reference their wire transfer with their first and last name. */
export function wireReference(firstName: string, lastName: string): string {
  return `${firstName} ${lastName}`.replace(/\s+/g, " ").trim();
}
