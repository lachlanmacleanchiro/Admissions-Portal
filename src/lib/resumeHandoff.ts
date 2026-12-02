// Hands a saved application from the sign-in page to the application wizard.
// Kept in sessionStorage (this tab only) and removed as soon as the wizard reads it.

export const RESUME_HANDOFF_KEY = "nzcc-resume-application";

export type ResumedApplication = {
  email: string;
  password: string;
  step: number;
  data: Record<string, unknown>;
  files: Record<string, { filename: string }>;
  savedAt: string;
};

export function storeResumedApplication(app: ResumedApplication) {
  sessionStorage.setItem(RESUME_HANDOFF_KEY, JSON.stringify(app));
}

export function takeResumedApplication(): ResumedApplication | null {
  try {
    const raw = sessionStorage.getItem(RESUME_HANDOFF_KEY);
    sessionStorage.removeItem(RESUME_HANDOFF_KEY);
    return raw ? (JSON.parse(raw) as ResumedApplication) : null;
  } catch {
    return null;
  }
}
