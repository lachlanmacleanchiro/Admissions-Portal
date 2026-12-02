/**
 * The offer letter: a built-in document template (Settings → Document Templates)
 * that is filled in and stored with every offer when it's sent. Client-safe.
 */
import { AUTO_VARIABLES, type TemplateVariable } from "@/lib/documentTemplates";

export const OFFER_LETTER_KEY = "OFFER_LETTER";

/** Variables only the offer letter has, filled from the offer being sent. */
export const OFFER_LETTER_VARIABLES: TemplateVariable[] = [
  { key: "offerType", label: "Offer type with “a” / “an” (a conditional / an unconditional)", sample: "a conditional" },
  { key: "academicYear", label: "Academic year of the offer", sample: "2027" },
  { key: "depositAmount", label: "Enrolment deposit", sample: "NZD $500" },
  { key: "respondBy", label: "Respond-by date (or “as soon as possible”)", sample: "15 January 2027" },
  { key: "conditions", label: "Conditions and notes (blank for unconditional offers)", sample: "" },
  { key: "paymentMethod", label: "How the deposit is paid", sample: "by card, using the link on the offer form" },
];

/** Variables offered in the template editor for the offer letter. */
export const OFFER_LETTER_VARIABLE_GROUPS = [
  { title: "From the offer", variables: OFFER_LETTER_VARIABLES },
  {
    title: "Applicant and staff",
    variables: AUTO_VARIABLES.filter((v) => !["currentStage", "interviewDate", "interviewTime"].includes(v.key)),
  },
];

export const OFFER_LETTER_SAMPLE_VALUES: Record<string, string> = {
  ...Object.fromEntries(AUTO_VARIABLES.map((v) => [v.key, v.sample])),
  ...Object.fromEntries(OFFER_LETTER_VARIABLES.map((v) => [v.key, v.sample])),
  conditions:
    "This offer is conditional on the following:\n\n- Provide your final NCEA Level 3 results\n\nPlease upload your results in the portal by 15 January 2027.",
};

export const DEFAULT_OFFER_LETTER = {
  name: "Offer letter",
  subject: "Offer of a place: Bachelor of Chiropractic",
  bodyMarkdown: `{{today}}

**{{fullName}}**
{{email}}

Dear {{preferredName}},

## Offer of a place in the Bachelor of Chiropractic

On behalf of the New Zealand College of Chiropractic, I am delighted to offer you a place in the Bachelor of Chiropractic programme for the {{academicYear}} academic year. This is {{offerType}} offer.

{{conditions}}

To accept your place, log in to the Applicant Portal, open **Offer**, choose your response and sign the form. Please respond by **{{respondBy}}**.

An enrolment deposit of **{{depositAmount}}** secures your place, paid {{paymentMethod}}. Please refer to Section 5.1, Enrolment Deposit and Refund Policy, of the Student Handbook.

Congratulations once again. We look forward to welcoming you to the College.

Ngā mihi,

{{staffName}}
Admissions, New Zealand College of Chiropractic`,
};

const VARIABLE_PATTERN = /\{\{\s*(\w+)\s*\}\}/g;

/**
 * Fills every {{variable}} in the letter. Unlike staff-sent documents, nothing is
 * asked for at send time, so unknown or empty variables become blank.
 */
export function fillOfferLetter(text: string, values: Record<string, string | undefined>): string {
  return text
    .replace(VARIABLE_PATTERN, (_, key: string) => values[key] ?? "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Markdown for the conditions block, from the offer's conditions and notes. */
export function offerConditionsMarkdown(type: "CONDITIONAL" | "UNCONDITIONAL", conditions: string[], notes: string | null): string {
  const parts: string[] = [];
  if (type === "CONDITIONAL" && conditions.length > 0) {
    parts.push("This offer is conditional on the following:", conditions.map((c) => `- ${c.replace(/\s+/g, " ").trim()}`).join("\n"));
  } else if (type === "CONDITIONAL") {
    parts.push("This offer is conditional. The conditions are set out below.");
  }
  if (notes?.trim()) parts.push(notes.trim());
  return parts.join("\n\n");
}
