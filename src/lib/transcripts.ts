/**
 * Applicants can upload their academic transcript at sign-up or choose to
 * send it later. If they choose later, they get this task, so it stays on
 * their list until it's done.
 */
export const TRANSCRIPT_TASK = {
  title: "Upload your academic transcript",
  description:
    "You chose to send your academic transcript after applying. Please upload it here so the admissions team can review your academic record.",
  documentInstructions:
    "Your most recent academic record, e.g. your NCEA Record of Achievement or university transcript. If you have more than one, combine them into a single file. PDF or Word document.",
} as const;
