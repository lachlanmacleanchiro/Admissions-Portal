import { CITIZENSHIP_PROOF_MIME_TYPES } from "@/lib/signupLaterTasks";

/** Files the online application can include, with the types each accepts. */
export const APPLY_FILE_FIELDS = ["citizenshipProof", "ieltsCertificate", "recommendationLetter", "transcript"] as const;
export type ApplyFileField = (typeof APPLY_FILE_FIELDS)[number];

const PDF = ["application/pdf"];
const PDF_OR_WORD = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

export const APPLY_FILE_MIME_TYPES: Record<ApplyFileField, string[]> = {
  citizenshipProof: CITIZENSHIP_PROOF_MIME_TYPES,
  ieltsCertificate: PDF,
  recommendationLetter: PDF_OR_WORD,
  transcript: PDF_OR_WORD,
};

/** The Document.documentType each application file is stored as. */
export const APPLY_FILE_DOCUMENT_TYPES: Record<ApplyFileField, string> = {
  citizenshipProof: "CITIZENSHIP_PROOF",
  ieltsCertificate: "IELTS_CERTIFICATE",
  recommendationLetter: "CHIROPRACTOR_RECOMMENDATION",
  transcript: "ACADEMIC_TRANSCRIPT",
};

export const APPLY_MAX_FILE_SIZE = 10 * 1024 * 1024;

export interface StoredApplyFile {
  key: string;
  storedFilename: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
}
