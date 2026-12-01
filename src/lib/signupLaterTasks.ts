/**
 * Documents applicants can choose to send after applying. If they skip one
 * at sign-up, they get the matching task, so it stays on their to-do list
 * in the student portal until it's done.
 */
export const TRANSCRIPT_TASK = {
  title: "Upload your academic transcript",
  description:
    "You chose to send your academic transcript after applying. Please upload it here so the admissions team can review your academic record.",
  documentInstructions:
    "Your most recent academic record, e.g. your NCEA Record of Achievement or university transcript. If you have more than one, combine them into a single file. PDF or Word document.",
} as const;

export const CITIZENSHIP_PROOF_TASK = {
  title: "Upload your citizenship or residency proof",
  description:
    "You chose to send proof of your citizenship or residency after applying. Please upload it here so the admissions team can confirm your eligibility.",
  documentInstructions:
    "Your passport, birth certificate, whakapapa or refugee documentation. A PDF or a clear, well-lit photo (JPG or PNG) is fine.",
} as const;

/** File types accepted for citizenship / residency proof, at sign-up and afterwards. */
export const CITIZENSHIP_PROOF_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png"];
export const CITIZENSHIP_PROOF_ACCEPT = ".pdf,.jpg,.jpeg,.png";
