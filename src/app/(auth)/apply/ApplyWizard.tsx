"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { uploadWithProgress } from "@/lib/uploadWithProgress";
import { UploadProgress } from "@/components/ui/UploadProgress";
import { RESIDENCY_STATUS_LABELS, RESIDENCY_STATUS_KEYS } from "@/lib/residency";
import { COUNTRIES, PRIORITY_COUNTRIES } from "@/lib/countries";
import { CITIZENSHIP_PROOF_ACCEPT, CITIZENSHIP_PROOF_MIME_TYPES } from "@/lib/signupLaterTasks";

// Steps are referred to by key, so they can be reordered without renumbering.
const STEPS = [
  { key: "path", title: "Choose Path" },
  { key: "account", title: "Create Your Account" },
  { key: "about", title: "About You" },
  { key: "contact", title: "Contact Details" },
  { key: "education", title: "Education Record" },
  { key: "english", title: "English Proficiency" },
  { key: "support", title: "Support & Disclosure" },
  { key: "integrity", title: "Academic Integrity" },
  { key: "experience", title: "Chiropractic Experience" },
  { key: "statement", title: "Personal Statement" },
  { key: "general", title: "General Information" },
  { key: "final", title: "Finalisation" },
] as const;
type StepKey = (typeof STEPS)[number]["key"];

const MAX_UPLOAD_SIZE = 10 * 1024 * 1024;
const DOC_ONLY_UPLOAD_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
const PDF_ONLY_UPLOAD_TYPES = ["application/pdf"];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface EducationEntry {
  level: "SECONDARY" | "TERTIARY";
  institutionName: string;
  country: string;
  yearStarted: string;
  qualification: string;
  yearCompleted: string;
}

interface ExperienceEntry {
  chiropractorName: string;
  status: "OBSERVING" | "UNDER_CARE";
}

interface FormState {
  category: "DOMESTIC" | "INTERNATIONAL" | "";
  intakeYearId: string;

  firstName: string;
  lastName: string;
  middleName: string;
  preferredFirstName: string;
  email: string;
  password: string;
  dateOfBirth: string;
  gender: string;
  preferredPronouns: string;
  maoriPacificaStatus: string;
  citizenshipCountry: string;
  isNzCitizen: "YES" | "NO" | "";
  residencyStatus: string;
  residencyStatusDetails: string;

  hasDisabilitySupportNeed: boolean;
  disabilitySupportCategory: string;
  hasCriminalConviction: boolean;
  criminalConvictionDetails: string;
  hasPendingLegalProceedings: boolean;
  pendingLegalProceedingsDetails: string;

  address: string;
  suburb: string;
  city: string;
  postcode: string;
  country: string;
  useAlternativeAddress: boolean;
  alternativeAddress: string;
  alternativeSuburb: string;
  alternativeCity: string;
  alternativePostcode: string;
  alternativeCountry: string;
  phone: string;

  hasCompletedTertiaryStudy: boolean;
  nationalStudentNumber: string;
  educationHistory: EducationEntry[];

  englishProficiencyStatus: string;
  ieltsTestDate: string;
  englishProficiencyDetails: string;

  hasPriorAcademicIssues: boolean;
  priorAcademicIssuesDetails: string;
  hasPriorComplaints: boolean;
  priorComplaintsDetails: string;
  hasDishonestyAllegations: boolean;
  dishonestyAllegationsDetails: string;

  chiropracticExperience: ExperienceEntry[];

  personalStatement: string;
  referralSource: string;

  declarationAccepted: boolean;
  declarationSignatureName: string;

  guardianName: string;
  guardianEmail: string;
  guardianPhone: string;
  guardianRelation: string;
}

const INITIAL_STATE: FormState = {
  category: "", intakeYearId: "",
  firstName: "", lastName: "", middleName: "", preferredFirstName: "", email: "", password: "",
  dateOfBirth: "", gender: "", preferredPronouns: "", maoriPacificaStatus: "", citizenshipCountry: "",
  isNzCitizen: "", residencyStatus: "", residencyStatusDetails: "",
  hasDisabilitySupportNeed: false, disabilitySupportCategory: "",
  hasCriminalConviction: false, criminalConvictionDetails: "",
  hasPendingLegalProceedings: false, pendingLegalProceedingsDetails: "",
  address: "", suburb: "", city: "", postcode: "", country: "", phone: "",
  useAlternativeAddress: false, alternativeAddress: "", alternativeSuburb: "", alternativeCity: "", alternativePostcode: "", alternativeCountry: "",
  hasCompletedTertiaryStudy: false, nationalStudentNumber: "", educationHistory: [],
  englishProficiencyStatus: "", ieltsTestDate: "", englishProficiencyDetails: "",
  hasPriorAcademicIssues: false, priorAcademicIssuesDetails: "",
  hasPriorComplaints: false, priorComplaintsDetails: "",
  hasDishonestyAllegations: false, dishonestyAllegationsDetails: "",
  chiropracticExperience: [],
  personalStatement: "", referralSource: "",
  declarationAccepted: false, declarationSignatureName: "",
  guardianName: "", guardianEmail: "", guardianPhone: "", guardianRelation: "",
};

type FileField = "citizenshipProof" | "ieltsCertificate" | "recommendationLetter" | "transcript";
const FILE_LABELS: Record<FileField, string> = {
  citizenshipProof: "Citizenship / residency proof",
  ieltsCertificate: "IELTS certificate",
  recommendationLetter: "Recommendation letter",
  transcript: "Academic transcript",
};

type Errors = Record<string, string>;
type EmailStatus = "idle" | "checking" | "taken" | "available";

/** Extra wizard state saved alongside the answers with "Save & exit". */
interface SavedExtras {
  transcriptLater?: boolean;
  citizenshipLater?: boolean;
  savedEducationIndices?: number[];
}

interface IntakeYearOption {
  id: string;
  year: number;
  label: string;
}

function StepShell({ stepIndex, children }: { stepIndex: number; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl shadow-sm p-5 sm:p-8">
      <div className="flex items-center justify-between mb-4 sm:mb-6">
        <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: "#999" }}>
          Step {stepIndex + 1} of {STEPS.length}
        </p>
        <p className="text-xs hidden sm:block" style={{ color: "#bbb" }}>{STEPS[stepIndex].title}</p>
      </div>
      <div className="w-full h-1 rounded-full mb-6 sm:mb-8" style={{ backgroundColor: "#F0F0EE" }}>
        <div
          className="h-1 rounded-full transition-all"
          style={{ width: `${((stepIndex + 1) / STEPS.length) * 100}%`, backgroundColor: "#114E3B" }}
        />
      </div>
      <h2 className="font-serif text-xl text-text mb-6">{STEPS[stepIndex].title}</h2>
      {children}
    </div>
  );
}

function FieldError({ name, message }: { name: string; message?: string }) {
  if (!message) return null;
  return <p id={`f-${name}-error`} className="text-xs text-red-flag mt-1">{message}</p>;
}

/** A file upload with an "I'll send this later" option, which gives the applicant a task instead. */
function UploadOrLater({
  name,
  label,
  hint,
  accept,
  file,
  onSelect,
  later,
  setLater,
  laterButton,
  laterBody,
  error,
  savedName,
}: {
  name: FileField;
  label: string;
  hint: string;
  accept: string;
  file: File | null;
  onSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  later: boolean;
  setLater: (later: boolean) => void;
  laterButton: string;
  laterBody: string;
  error?: string;
  /** A file already stored with their saved application. */
  savedName?: string;
}) {
  return (
    <div id={`f-${name}`}>
      <label htmlFor={`f-${name}-input`} className="text-sm font-semibold text-text mb-1.5 block">{label}</label>
      <p className="text-xs text-text-muted mb-2">{hint}</p>
      {later ? (
        <div className="rounded-lg px-4 py-3 text-sm" style={{ backgroundColor: "#EEF5F1", color: "#114E3B" }}>
          <p className="font-semibold">You&apos;ll send this later</p>
          <p className="text-xs mt-0.5" style={{ color: "#2f6b55" }}>{laterBody}</p>
          <button type="button" onClick={() => setLater(false)} className="text-xs font-semibold underline mt-2">
            Upload it now instead
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {savedName && !file && (
            <p className="text-xs rounded-lg px-3 py-2" style={{ backgroundColor: "#EEF5F1", color: "#114E3B" }}>
              Saved with your application: <strong className="break-all">{savedName}</strong>. Choose a new file below only if you want to replace it.
            </p>
          )}
          <input
            id={`f-${name}-input`}
            type="file"
            onChange={onSelect}
            accept={accept}
            aria-invalid={!!error || undefined}
            aria-describedby={error ? `f-${name}-error` : undefined}
            className="text-sm"
          />
          {file && !error && <p className="text-xs" style={{ color: "#114E3B" }}>Selected: {file.name}</p>}
          <FieldError name={name} message={error} />
          {!file && !savedName && (
            <div>
              <Button variant="secondary" size="sm" type="button" onClick={() => setLater(true)}>
                {laterButton}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ApplyWizard({ openIntakeYears }: { openIntakeYears: IntakeYearOption[] }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  // With only one intake open there's nothing to choose, so preselect it.
  const [form, setForm] = useState<FormState>(() =>
    openIntakeYears.length === 1 ? { ...INITIAL_STATE, intakeYearId: openIntakeYears[0].id } : INITIAL_STATE
  );
  const [citizenshipProof, setCitizenshipProof] = useState<File | null>(null);
  const [ieltsCertificate, setIeltsCertificate] = useState<File | null>(null);
  const [recommendationLetter, setRecommendationLetter] = useState<File | null>(null);
  const [transcript, setTranscript] = useState<File | null>(null);
  // Applicants can send these later; they get a task for each one skipped.
  const [transcriptLater, setTranscriptLater] = useState(false);
  const [citizenshipLater, setCitizenshipLater] = useState(false);
  const [fileErrors, setFileErrors] = useState<Partial<Record<FileField, string>>>({});
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  // 0–1 while the application and its files upload; null otherwise.
  const [submitProgress, setSubmitProgress] = useState<number | null>(null);
  const [savedEducationIndices, setSavedEducationIndices] = useState<Set<number>>(new Set());
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [emailCheckStatus, setEmailCheckStatus] = useState<EmailStatus>("idle");
  const [showPassword, setShowPassword] = useState(false);
  // Cloud save: the email + password a saved application was opened or saved with,
  // the files already stored with it, and the "Save & exit" / "Continue" screens.
  const [draftAuth, setDraftAuth] = useState<{ email: string; password: string } | null>(null);
  const [savedFiles, setSavedFiles] = useState<Partial<Record<FileField, { filename: string }>>>({});
  const [restored, setRestored] = useState<{ savedAt: string } | null>(null);
  const [savedScreenEmail, setSavedScreenEmail] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [resumeOpen, setResumeOpen] = useState(false);
  const [resumeEmail, setResumeEmail] = useState("");
  const [resumePassword, setResumePassword] = useState("");
  const [resumeError, setResumeError] = useState("");
  const [isResuming, setIsResuming] = useState(false);

  const stepKey: StepKey = STEPS[step].key;
  const emailCheckSeq = useRef(0);
  const pendingFocus = useRef<string | null>(null);
  const prevStep = useRef(step);

  // ── "Continue my application" links (from the saved-application email or login page) ──
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("continue") === "1") {
      setResumeOpen(true);
      setResumeEmail(params.get("email") ?? "");
    }
  }, []);

  // ── Warn before leaving mid-application without saving ──
  useEffect(() => {
    if (isSubmitted || savedScreenEmail || step === 0) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isSubmitted, savedScreenEmail, step]);

  // ── Scroll: to the first problem after validation, otherwise to the top on a new step ──
  useEffect(() => {
    if (pendingFocus.current) {
      const key = pendingFocus.current;
      pendingFocus.current = null;
      prevStep.current = step;
      const el = document.getElementById(`f-${key}`);
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      const focusable = el.matches("input, select, textarea")
        ? el
        : el.querySelector<HTMLElement>("input, select, textarea, button");
      focusable?.focus({ preventScroll: true });
      return;
    }
    if (prevStep.current !== step) {
      prevStep.current = step;
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });

  // ── Email: check it isn't already registered ──
  const checkEmail = useCallback(async (email: string): Promise<EmailStatus> => {
    const seq = ++emailCheckSeq.current;
    setEmailCheckStatus("checking");
    try {
      const res = await fetch(`/api/apply/check-email?email=${encodeURIComponent(email)}`);
      const data = await res.json();
      const status: EmailStatus = data.exists ? "taken" : "available";
      if (seq === emailCheckSeq.current) setEmailCheckStatus(status);
      return status;
    } catch {
      if (seq === emailCheckSeq.current) setEmailCheckStatus("idle");
      return "idle";
    }
  }, []);

  useEffect(() => {
    const email = form.email.trim();
    if (!email || !EMAIL_PATTERN.test(email)) {
      emailCheckSeq.current++;
      setEmailCheckStatus("idle");
      return;
    }
    const timeout = setTimeout(() => void checkEmail(email), 500);
    return () => clearTimeout(timeout);
  }, [form.email, checkEmail]);

  function set<K extends keyof FormState>(field: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      if (!prev[field as string]) return prev;
      const next = { ...prev };
      delete next[field as string];
      return next;
    });
  }

  /** Props wiring a field to its error message, so it's highlighted and can be scrolled to. */
  function fieldProps(name: string) {
    return {
      id: `f-${name}`,
      error: errors[name],
      "aria-invalid": errors[name] ? true : undefined,
    };
  }

  function handleFileSelect(
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (file: File | null) => void,
    field: FileField,
    allowedTypes: string[]
  ) {
    const file = e.target.files?.[0] ?? null;
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (!file) { setter(null); setFileErrors((prev) => ({ ...prev, [field]: undefined })); return; }
    if (file.size > MAX_UPLOAD_SIZE) {
      setFileErrors((prev) => ({ ...prev, [field]: "This file is larger than 10MB. Try a smaller file or a lower-resolution scan." }));
      e.target.value = "";
      setter(null);
      return;
    }
    if (!allowedTypes.includes(file.type)) {
      setFileErrors((prev) => ({ ...prev, [field]: "This file type isn't accepted. Check the allowed types above." }));
      e.target.value = "";
      setter(null);
      return;
    }
    setFileErrors((prev) => ({ ...prev, [field]: undefined }));
    setter(file);
  }

  /** Errors for one step, in the order the fields appear on screen. */
  function validateStep(key: StepKey, emailStatus: EmailStatus = emailCheckStatus): Errors {
    const e: Errors = {};
    const required = (name: keyof FormState, message: string) => {
      const value = form[name];
      if (typeof value === "string" && !value.trim()) e[name] = message;
    };

    switch (key) {
      case "path":
        if (!form.category) e.category = "Choose whether you're applying as a domestic or international student.";
        if (!form.intakeYearId) e.intakeYearId = "Choose the intake you're applying for.";
        break;
      case "account":
        required("firstName", "Enter your first name.");
        required("lastName", "Enter your last name.");
        if (!form.email.trim()) e.email = "Enter your email address.";
        else if (!EMAIL_PATTERN.test(form.email.trim())) e.email = "Enter a valid email address, like name@example.com.";
        else if (emailStatus === "taken") e.email = "This email is already registered.";
        if (form.password.length < 8) e.password = form.password ? "Use at least 8 characters." : "Create a password.";
        break;
      case "about":
        required("dateOfBirth", "Enter your date of birth.");
        required("gender", "Select your gender.");
        required("maoriPacificaStatus", "Select your Māori / Pacifica status.");
        if (form.category === "DOMESTIC") {
          if (!form.isNzCitizen) e.isNzCitizen = "Tell us whether you're a New Zealand citizen.";
          if (form.isNzCitizen === "NO") {
            required("residencyStatus", "Select your residency status.");
            if (form.residencyStatus === "OTHER") required("residencyStatusDetails", "Describe your residency status.");
            required("citizenshipCountry", "Select your country of citizenship.");
          }
        } else {
          required("citizenshipCountry", "Select your country of citizenship.");
        }
        if (!citizenshipLater) {
          if (fileErrors.citizenshipProof) e.citizenshipProof = fileErrors.citizenshipProof;
          else if (!citizenshipProof && !savedFiles.citizenshipProof) e.citizenshipProof = "Upload your citizenship or residency proof, or choose to send it later.";
        }
        break;
      case "contact":
        required("address", "Enter your street address.");
        required("suburb", "Enter your suburb.");
        required("city", "Enter your city.");
        required("postcode", "Enter your postcode.");
        required("country", "Enter your country.");
        if (form.useAlternativeAddress) {
          required("alternativeAddress", "Enter the street address, or untick the alternative address box.");
          required("alternativeCity", "Enter the city.");
          required("alternativeCountry", "Enter the country.");
        }
        break;
      case "education":
        if (form.educationHistory.length === 0) e.educationHistory = "Add at least one school or institution.";
        else if (form.educationHistory.some((x) => !x.institutionName.trim() || !x.country.trim() || !x.yearStarted.trim())) {
          e.educationHistory = "Each entry needs an institution name, country and year started. Complete or remove the unfinished ones.";
        }
        if (!transcriptLater) {
          if (fileErrors.transcript) e.transcript = fileErrors.transcript;
          else if (!transcript && !savedFiles.transcript) e.transcript = "Upload your academic transcript, or choose to send it later.";
        }
        break;
      case "english":
        required("englishProficiencyStatus", "Select your English proficiency status.");
        if (form.englishProficiencyStatus === "IELTS_BOOKED") required("ieltsTestDate", "Enter your IELTS test date.");
        if (form.englishProficiencyStatus === "IELTS_CERTIFIED") {
          if (fileErrors.ieltsCertificate) e.ieltsCertificate = fileErrors.ieltsCertificate;
          else if (!ieltsCertificate && !savedFiles.ieltsCertificate) e.ieltsCertificate = "Upload your IELTS certificate.";
        }
        if (form.englishProficiencyStatus === "HANDBOOK_MET") required("englishProficiencyDetails", "Tell us which requirement you meet.");
        break;
      case "support":
        if (form.hasDisabilitySupportNeed) required("disabilitySupportCategory", "Tell us about your support need.");
        if (form.hasCriminalConviction) required("criminalConvictionDetails", "Give details of your conviction(s).");
        if (form.hasPendingLegalProceedings) required("pendingLegalProceedingsDetails", "Give details of the pending proceedings.");
        break;
      case "integrity":
        if (form.hasPriorAcademicIssues) required("priorAcademicIssuesDetails", "Give details of the academic issues.");
        if (form.hasPriorComplaints) required("priorComplaintsDetails", "Give details of the complaint(s).");
        if (form.hasDishonestyAllegations) required("dishonestyAllegationsDetails", "Give details of the allegation(s).");
        break;
      case "experience":
        if (form.chiropracticExperience.some((x) => !x.chiropractorName.trim())) {
          e.chiropracticExperience = "Enter the chiropractor's name for each entry, or remove the empty ones.";
        }
        if (fileErrors.recommendationLetter) e.recommendationLetter = fileErrors.recommendationLetter;
        break;
      case "statement": {
        const words = form.personalStatement.trim() ? form.personalStatement.trim().split(/\s+/).length : 0;
        if (!words) e.personalStatement = "Write your personal statement.";
        else if (words > 250) e.personalStatement = `Shorten your statement to 250 words or fewer (currently ${words}).`;
        break;
      }
      case "general":
        required("referralSource", "Tell us how you heard about NZCC.");
        break;
      case "final":
        if (!form.declarationAccepted) e.declarationAccepted = "Tick the declaration to confirm your information is true and complete.";
        required("declarationSignatureName", "Type your full legal name as your signature.");
        break;
    }
    return e;
  }

  function showErrors(e: Errors) {
    setErrors(e);
    pendingFocus.current = Object.keys(e)[0] ?? null;
  }

  async function next() {
    setError("");
    let emailStatus = emailCheckStatus;
    // Don't make them wait for the background check: run it now if it hasn't finished.
    if (stepKey === "account" && EMAIL_PATTERN.test(form.email.trim()) && emailStatus !== "taken" && emailStatus !== "available") {
      emailStatus = await checkEmail(form.email.trim());
    }
    const e = validateStep(stepKey, emailStatus);
    if (Object.keys(e).length > 0) { showErrors(e); return; }
    setErrors({});
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  function back() {
    setError("");
    setErrors({});
    setStep((s) => Math.max(s - 1, 0));
  }

  /** Clears the form on this device back to a blank application. */
  function resetForm() {
    setForm(openIntakeYears.length === 1 ? { ...INITIAL_STATE, intakeYearId: openIntakeYears[0].id } : INITIAL_STATE);
    setCitizenshipProof(null);
    setIeltsCertificate(null);
    setRecommendationLetter(null);
    setTranscript(null);
    setTranscriptLater(false);
    setCitizenshipLater(false);
    setSavedEducationIndices(new Set());
    setSavedFiles({});
    setDraftAuth(null);
    setFileErrors({});
    setErrors({});
    setError("");
    setRestored(null);
    setShowPassword(false);
    setEmailCheckStatus("idle");
    setStep(0);
  }

  async function startOver() {
    if (draftAuth) {
      if (!window.confirm("Start over? This permanently deletes your saved application, including any files you attached.")) return;
      await fetch("/api/apply/draft/discard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draftAuth),
      }).catch(() => {});
    } else if (!window.confirm("Clear everything you've entered and start again?")) {
      return;
    }
    resetForm();
  }

  /** "Save & exit": stores the application (and attached files) online, then clears it from this device. */
  async function saveAndExit() {
    setError("");
    let emailStatus = emailCheckStatus;
    if (EMAIL_PATTERN.test(form.email.trim()) && emailStatus !== "taken" && emailStatus !== "available") {
      emailStatus = await checkEmail(form.email.trim());
    }
    const accountErrors = validateStep("account", emailStatus);
    if (Object.keys(accountErrors).length > 0) {
      const accountIndex = STEPS.findIndex((st) => st.key === "account");
      if (step !== accountIndex) setStep(accountIndex);
      showErrors(accountErrors);
      setError("To save your application, first add your email and a password. You'll use them to continue later.");
      return;
    }

    setIsSaving(true);
    const { password, ...answers } = form;
    const extras: SavedExtras = { transcriptLater, citizenshipLater, savedEducationIndices: Array.from(savedEducationIndices) };
    const formData = new FormData();
    formData.append(
      "payload",
      JSON.stringify({
        lookup: draftAuth ?? undefined,
        email: form.email.trim(),
        password,
        firstName: form.firstName.trim(),
        step,
        data: { ...answers, ...extras },
        removeFiles: [citizenshipLater && "citizenshipProof", transcriptLater && "transcript"].filter(Boolean),
      })
    );
    if (citizenshipProof && !citizenshipLater) formData.append("citizenshipProof", citizenshipProof);
    if (ieltsCertificate) formData.append("ieltsCertificate", ieltsCertificate);
    if (recommendationLetter) formData.append("recommendationLetter", recommendationLetter);
    if (transcript && !transcriptLater) formData.append("transcript", transcript);

    setSubmitProgress(0);
    const res = await uploadWithProgress<{ error?: string }>("/api/apply/draft", formData, setSubmitProgress);
    setSubmitProgress(null);
    setIsSaving(false);
    if (!res.ok) {
      setError(res.data?.error ?? "Your application wasn't saved. Check your connection and try again.");
      return;
    }
    const email = form.email.trim();
    resetForm();
    setSavedScreenEmail(email);
    window.scrollTo({ top: 0 });
  }

  /** "Continue a saved application": loads it with the email + password it was saved with. */
  async function resumeSaved(e: React.FormEvent) {
    e.preventDefault();
    setResumeError("");
    if (!resumeEmail.trim() || !resumePassword) {
      setResumeError("Enter the email and password you used when you saved your application.");
      return;
    }
    setIsResuming(true);
    const res = await fetch("/api/apply/draft/resume", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: resumeEmail.trim(), password: resumePassword }),
    }).catch(() => null);
    setIsResuming(false);
    if (!res) {
      setResumeError("We couldn't reach the server. Check your connection and try again.");
      return;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setResumeError(data.error ?? "We couldn't open your saved application. Try again.");
      return;
    }

    const { transcriptLater: tLater, citizenshipLater: cLater, savedEducationIndices: eduIdx, ...answers } = (data.data ?? {}) as Partial<FormState> & SavedExtras;
    const intakeStillOpen = openIntakeYears.some((iy) => iy.id === answers.intakeYearId);
    resetForm();
    setForm({
      ...INITIAL_STATE,
      ...answers,
      password: resumePassword,
      intakeYearId: intakeStillOpen ? answers.intakeYearId! : openIntakeYears.length === 1 ? openIntakeYears[0].id : "",
    });
    setTranscriptLater(!!tLater);
    setCitizenshipLater(!!cLater);
    setSavedEducationIndices(new Set(eduIdx ?? []));
    setSavedFiles(data.files ?? {});
    setDraftAuth({ email: data.email, password: resumePassword });
    setRestored({ savedAt: data.savedAt });
    setStep(Math.min(Math.max(0, Number(data.step) || 0), STEPS.length - 1));
    setResumeOpen(false);
    setResumePassword("");
    setSavedScreenEmail(null);
  }

  async function handleSubmit() {
    setError("");
    // Check every step, not just this one: a restored draft may be missing the password or files.
    for (let i = 0; i < STEPS.length; i++) {
      const e = validateStep(STEPS[i].key);
      if (Object.keys(e).length > 0) {
        if (i !== step) setStep(i);
        showErrors(e);
        if (i !== step) setError(`Some details on "${STEPS[i].title}" need your attention.`);
        return;
      }
    }
    setErrors({});
    setIsLoading(true);

    const isDomestic = form.category === "DOMESTIC";
    const payload = {
      category: form.category, intakeYearId: form.intakeYearId,
      firstName: form.firstName.trim(), lastName: form.lastName.trim(), middleName: form.middleName || undefined,
      preferredFirstName: form.preferredFirstName || undefined, email: form.email.trim(), password: form.password,
      dateOfBirth: form.dateOfBirth, gender: form.gender, preferredPronouns: form.preferredPronouns || undefined,
      maoriPacificaStatus: form.maoriPacificaStatus,
      // NZ citizens aren't asked for their country of citizenship separately.
      citizenshipCountry: isDomestic && form.isNzCitizen === "YES" ? "New Zealand" : form.citizenshipCountry,
      isNzCitizen: isDomestic && form.isNzCitizen ? form.isNzCitizen === "YES" : undefined,
      residencyStatus: isDomestic && form.isNzCitizen === "NO" ? form.residencyStatus : undefined,
      residencyStatusDetails: isDomestic && form.isNzCitizen === "NO" && form.residencyStatus === "OTHER" ? form.residencyStatusDetails.trim() : undefined,
      hasDisabilitySupportNeed: form.hasDisabilitySupportNeed, disabilitySupportCategory: form.disabilitySupportCategory || undefined,
      hasCriminalConviction: form.hasCriminalConviction, criminalConvictionDetails: form.hasCriminalConviction ? form.criminalConvictionDetails : undefined,
      hasPendingLegalProceedings: form.hasPendingLegalProceedings, pendingLegalProceedingsDetails: form.hasPendingLegalProceedings ? form.pendingLegalProceedingsDetails : undefined,
      phone: form.phone || undefined, address: form.address, suburb: form.suburb || undefined, city: form.city,
      postcode: form.postcode, country: form.country,
      useAlternativeAddress: form.useAlternativeAddress,
      alternativeAddress: form.useAlternativeAddress ? form.alternativeAddress : undefined,
      alternativeSuburb: form.useAlternativeAddress ? form.alternativeSuburb : undefined,
      alternativeCity: form.useAlternativeAddress ? form.alternativeCity : undefined,
      alternativePostcode: form.useAlternativeAddress ? form.alternativePostcode : undefined,
      alternativeCountry: form.useAlternativeAddress ? form.alternativeCountry : undefined,
      hasCompletedTertiaryStudy: form.hasCompletedTertiaryStudy, nationalStudentNumber: form.nationalStudentNumber || undefined,
      educationHistory: form.educationHistory.map((e) => ({
        level: e.level, institutionName: e.institutionName, country: e.country,
        yearStarted: parseInt(e.yearStarted, 10), qualification: e.qualification || undefined,
        yearCompleted: e.yearCompleted ? parseInt(e.yearCompleted, 10) : undefined,
      })),
      chiropracticExperience: form.chiropracticExperience.map((e) => ({
        chiropractorName: e.chiropractorName, status: e.status,
      })),
      englishProficiencyStatus: form.englishProficiencyStatus,
      ieltsTestDate: form.ieltsTestDate || undefined,
      englishProficiencyDetails: form.englishProficiencyDetails || undefined,
      hasPriorAcademicIssues: form.hasPriorAcademicIssues, priorAcademicIssuesDetails: form.hasPriorAcademicIssues ? form.priorAcademicIssuesDetails : undefined,
      hasPriorComplaints: form.hasPriorComplaints, priorComplaintsDetails: form.hasPriorComplaints ? form.priorComplaintsDetails : undefined,
      hasDishonestyAllegations: form.hasDishonestyAllegations, dishonestyAllegationsDetails: form.hasDishonestyAllegations ? form.dishonestyAllegationsDetails : undefined,
      personalStatement: form.personalStatement, referralSource: form.referralSource,
      declarationSignatureName: form.declarationSignatureName,
      guardianName: form.guardianName || undefined, guardianEmail: form.guardianEmail || undefined,
      guardianPhone: form.guardianPhone || undefined, guardianRelation: form.guardianRelation || undefined,
    };

    // Files already stored with a saved application are reused rather than re-uploaded.
    const useSavedFiles = (Object.keys(savedFiles) as FileField[]).filter((field) => {
      if (field === "citizenshipProof") return !citizenshipProof && !citizenshipLater;
      if (field === "transcript") return !transcript && !transcriptLater;
      if (field === "ieltsCertificate") return !ieltsCertificate && form.englishProficiencyStatus === "IELTS_CERTIFIED";
      return !recommendationLetter;
    });

    const formData = new FormData();
    formData.append("payload", JSON.stringify({ ...payload, draftLookup: draftAuth ?? undefined, useSavedFiles }));
    if (citizenshipProof && !citizenshipLater) formData.append("citizenshipProof", citizenshipProof);
    if (ieltsCertificate && form.englishProficiencyStatus === "IELTS_CERTIFIED") formData.append("ieltsCertificate", ieltsCertificate);
    if (recommendationLetter) formData.append("recommendationLetter", recommendationLetter);
    if (transcript && !transcriptLater) formData.append("transcript", transcript);

    setSubmitProgress(0);
    const res = await uploadWithProgress<{ error?: string }>("/api/apply", formData, setSubmitProgress);
    setIsLoading(false);
    setSubmitProgress(null);

    if (!res.ok) {
      setError(res.data?.error ?? "Your application wasn't sent. Check your connection and try again — your answers are still here.");
      return;
    }

    setIsSubmitted(true);
  }

  function addEducationEntry() {
    set("educationHistory", [
      ...form.educationHistory,
      { level: "SECONDARY", institutionName: "", country: "", yearStarted: "", qualification: "", yearCompleted: "" },
    ]);
  }

  function updateEducationEntry(index: number, field: keyof EducationEntry, value: string) {
    const next = [...form.educationHistory];
    next[index] = { ...next[index], [field]: value };
    set("educationHistory", next);
  }

  function removeEducationEntry(index: number) {
    set("educationHistory", form.educationHistory.filter((_, i) => i !== index));
    setSavedEducationIndices((prev) => {
      const next = new Set<number>();
      for (const i of prev) {
        if (i < index) next.add(i);
        else if (i > index) next.add(i - 1);
      }
      return next;
    });
  }

  function saveEducationEntry(index: number) {
    setSavedEducationIndices((prev) => new Set(prev).add(index));
  }

  function editEducationEntry(index: number) {
    setSavedEducationIndices((prev) => {
      const next = new Set(prev);
      next.delete(index);
      return next;
    });
  }

  function addExperienceEntry() {
    set("chiropracticExperience", [...form.chiropracticExperience, { chiropractorName: "", status: "OBSERVING" }]);
  }

  function updateExperienceEntry(index: number, field: keyof ExperienceEntry, value: string) {
    const next = [...form.chiropracticExperience];
    next[index] = { ...next[index], [field]: value };
    set("chiropracticExperience", next);
  }

  function removeExperienceEntry(index: number) {
    set("chiropracticExperience", form.chiropracticExperience.filter((_, i) => i !== index));
  }

  const wordCount = form.personalStatement.trim() ? form.personalStatement.trim().split(/\s+/).length : 0;
  const errorCount = Object.keys(errors).length;

  if (savedScreenEmail) {
    return (
      <div className="bg-white rounded-xl shadow-sm px-6 sm:px-10 py-12 sm:py-14 flex flex-col items-center text-center">
        <div className="w-16 h-16 rounded-full flex items-center justify-center mb-6" style={{ backgroundColor: "rgba(17,78,59,0.1)" }}>
          <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: "#114E3B" }} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 4h11l3 3v13H5V4zm3 0v5h7V4M8 20v-6h8v6" />
          </svg>
        </div>
        <h2 className="font-serif text-2xl text-text mb-4">Your application is saved</h2>
        <p className="text-sm text-text-muted max-w-lg leading-relaxed">
          You&apos;ve been signed out of your application on this device. To carry on — here or on another phone, tablet or computer — go to the application page, choose <strong>Continue a saved application</strong>, and enter:
        </p>
        <ul className="text-sm mt-4 text-left rounded-lg px-5 py-3 max-w-md w-full" style={{ backgroundColor: "#F8F8F6", color: "#333" }}>
          <li>Email: <strong className="break-all">{savedScreenEmail}</strong></li>
          <li>The password you created</li>
        </ul>
        <p className="text-sm text-text-muted max-w-lg leading-relaxed mt-4">
          We&apos;ve also emailed you a link to continue. Saved applications are kept for 30 days after your last save.
        </p>
        <Button
          className="mt-8"
          onClick={() => {
            setResumeEmail(savedScreenEmail);
            setResumeOpen(true);
            setSavedScreenEmail(null);
          }}
        >
          Continue now
        </Button>
      </div>
    );
  }

  if (isSubmitted) {
    return (
      <div className="bg-white rounded-xl shadow-sm px-6 sm:px-10 py-12 sm:py-14 flex flex-col items-center text-center">
        <div className="w-16 h-16 rounded-full flex items-center justify-center mb-6" style={{ backgroundColor: "rgba(34,197,94,0.12)" }}>
          <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} style={{ color: "#22c55e" }}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h2 className="font-serif text-2xl text-text mb-4">Your Application Has Been Submitted</h2>
        <p className="text-sm text-text-muted max-w-lg leading-relaxed">
          Thank you for applying to the New Zealand College of Chiropractic. One of our team will be in touch
          with you soon to discuss your application.
        </p>
        <p className="text-sm text-text-muted max-w-lg leading-relaxed mt-4">
          You can track the progress of your application at any time through the applicant portal, using the
          email address (<strong className="break-all">{form.email}</strong>) and password you just set.
        </p>
        {(citizenshipLater || transcriptLater) && (
          <p className="text-sm max-w-lg leading-relaxed mt-4 rounded-lg px-4 py-3" style={{ backgroundColor: "#EEF5F1", color: "#114E3B" }}>
            You chose to send {[citizenshipLater && "your citizenship / residency proof", transcriptLater && "your academic transcript"].filter(Boolean).join(" and ")} later.
            You&apos;ll find {citizenshipLater && transcriptLater ? "them" : "it"} under My Tasks when you log in.
          </p>
        )}
        <Button onClick={() => router.push("/login?registered=1")} className="mt-8">
          Go to Login
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {restored && (
        <div role="status" className="rounded-xl px-4 sm:px-5 py-4 text-sm" style={{ backgroundColor: "#EEF5F1", border: "1px solid rgba(17,78,59,0.15)", color: "#114E3B" }}>
          <p className="font-semibold">Welcome back — we&apos;ve opened your saved application</p>
          <p className="text-xs mt-1" style={{ color: "#2f6b55" }}>
            {`Last saved ${new Date(restored.savedAt).toLocaleString("en-NZ", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}. `}
            Press <strong>Save &amp; exit</strong> at any time to save your progress again.
          </p>
          <div className="flex gap-4 mt-2">
            <button type="button" onClick={() => setRestored(null)} className="text-xs font-semibold underline">Dismiss</button>
            <button type="button" onClick={startOver} className="text-xs font-semibold underline" style={{ color: "#a93226" }}>Start over</button>
          </div>
        </div>
      )}

      <StepShell stepIndex={step}>
        {stepKey === "path" && (
          <div className="flex flex-col gap-4">
            <div className="rounded-xl px-4 py-3" style={{ backgroundColor: "#F8F8F6", border: "1px solid rgba(0,0,0,0.06)" }}>
              {resumeOpen ? (
                <form onSubmit={resumeSaved} className="flex flex-col gap-3" aria-labelledby="resume-heading">
                  <p id="resume-heading" className="text-sm font-semibold text-text">Continue a saved application</p>
                  <p className="text-xs text-text-muted -mt-2">Enter the email and password you used when you saved it.</p>
                  <Input label="Email" id="resume-email" type="email" inputMode="email" autoComplete="email" value={resumeEmail} onChange={(e) => setResumeEmail(e.target.value)} />
                  <Input label="Password" id="resume-password" type="password" autoComplete="current-password" value={resumePassword} onChange={(e) => setResumePassword(e.target.value)} />
                  {resumeError && <p role="alert" className="text-xs text-red-flag">{resumeError}</p>}
                  <div className="flex gap-3">
                    <Button type="submit" size="sm" isLoading={isResuming}>Continue</Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => { setResumeOpen(false); setResumeError(""); }}>Cancel</Button>
                  </div>
                </form>
              ) : (
                <p className="text-sm" style={{ color: "#444" }}>
                  Started an application already?{" "}
                  <button type="button" onClick={() => setResumeOpen(true)} className="font-semibold underline" style={{ color: "#114E3B" }}>
                    Continue a saved application
                  </button>
                </p>
              )}
            </div>
            <p className="text-sm text-text-muted mb-2">Select the option that best describes your application.</p>
            <div id="f-category" role="group" aria-label="Applicant type" className="grid grid-cols-2 gap-3">
              {([
                ["DOMESTIC", "NZ Domestic"],
                ["INTERNATIONAL", "International"],
              ] as const).map(([cat, label]) => {
                const isSelected = form.category === cat;
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => set("category", cat)}
                    className="px-4 py-5 rounded-xl text-sm font-semibold text-left transition-colors"
                    style={{
                      backgroundColor: isSelected ? "#114E3B" : "#F8F8F6",
                      color: isSelected ? "#fff" : "#333",
                      border: `1.5px solid ${isSelected ? "#114E3B" : errors.category ? "#c0392b" : "rgba(0,0,0,0.1)"}`,
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <FieldError name="category" message={errors.category} />

            <div className="mt-2">
              {openIntakeYears.length === 0 ? (
                <>
                  <p className="text-sm font-semibold text-text mb-1.5">Intake year *</p>
                  <p className="text-sm" style={{ color: "#c0392b" }}>
                    There are no intakes currently open for applications. Please check back later.
                  </p>
                </>
              ) : (
                <Select label="Intake year *" {...fieldProps("intakeYearId")} value={form.intakeYearId} onChange={(e) => set("intakeYearId", e.target.value)}>
                  <option value="">Select an intake…</option>
                  {openIntakeYears.map((iy) => (
                    <option key={iy.id} value={iy.id}>{iy.year}</option>
                  ))}
                </Select>
              )}
            </div>
          </div>
        )}

        {stepKey === "account" && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-text-muted -mt-2">You&apos;ll use these details to log in and track your application.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="First / given name *" {...fieldProps("firstName")} autoComplete="given-name" value={form.firstName} onChange={(e) => set("firstName", e.target.value)} />
              <Input label="Last / family name *" {...fieldProps("lastName")} autoComplete="family-name" value={form.lastName} onChange={(e) => set("lastName", e.target.value)} />
              <Input label="Middle name" id="f-middleName" autoComplete="additional-name" value={form.middleName} onChange={(e) => set("middleName", e.target.value)} />
              <Input label="Preferred first name" id="f-preferredFirstName" autoComplete="nickname" value={form.preferredFirstName} onChange={(e) => set("preferredFirstName", e.target.value)} />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="f-email" className="text-sm font-semibold text-text">Email address *</label>
              <div className="relative">
                <input
                  id="f-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={(e) => set("email", e.target.value)}
                  onBlur={() => {
                    const email = form.email.trim();
                    if (EMAIL_PATTERN.test(email) && emailCheckStatus === "idle") void checkEmail(email);
                  }}
                  aria-invalid={errors.email || emailCheckStatus === "taken" ? true : undefined}
                  aria-describedby="f-email-status"
                  className="w-full px-4 py-2.5 pr-10 rounded-lg text-sm text-text placeholder:text-text-light focus:outline-none transition-colors"
                  style={{
                    backgroundColor: "#F8F8F6",
                    border: errors.email || emailCheckStatus === "taken" ? "1.5px solid #c0392b" : "1.5px solid rgba(0,0,0,0.1)",
                  }}
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2" aria-hidden="true">
                  {emailCheckStatus === "checking" && (
                    <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none" style={{ color: "#888" }}>
                      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" strokeOpacity="0.25" />
                      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                    </svg>
                  )}
                  {emailCheckStatus === "available" && (
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="#2F964A" strokeWidth="2.5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </div>
              </div>
              <div id="f-email-status" aria-live="polite">
                {emailCheckStatus === "taken" ? (
                  <p className="text-xs text-red-flag">
                    This email is already registered. If it&apos;s yours,{" "}
                    <Link href="/login" className="font-semibold underline">log in</Link> to see your application, or{" "}
                    <Link href="/forgot-password" className="font-semibold underline">reset your password</Link>.
                  </p>
                ) : (
                  errors.email && <p className="text-xs text-red-flag">{errors.email}</p>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="f-password" className="text-sm font-semibold text-text">Password *</label>
              <div className="relative">
                <input
                  id="f-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(e) => set("password", e.target.value)}
                  aria-invalid={errors.password ? true : undefined}
                  aria-describedby="f-password-hint"
                  className="w-full px-4 py-2.5 pr-16 rounded-lg text-sm text-text focus:outline-none transition-colors"
                  style={{ backgroundColor: "#F8F8F6", border: errors.password ? "1.5px solid #c0392b" : "1.5px solid rgba(0,0,0,0.1)" }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-pressed={showPassword}
                  aria-controls="f-password"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2.5 py-1.5 text-xs font-semibold rounded"
                  style={{ color: "#114E3B" }}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              <p id="f-password-hint" className={errors.password ? "text-xs text-red-flag" : "text-xs text-text-muted"}>
                {errors.password ?? "At least 8 characters."}
              </p>
            </div>
          </div>
        )}

        {stepKey === "about" && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="Date of birth *" type="date" {...fieldProps("dateOfBirth")} autoComplete="bday" value={form.dateOfBirth} onChange={(e) => set("dateOfBirth", e.target.value)} />
              <Select label="Gender *" {...fieldProps("gender")} value={form.gender} onChange={(e) => set("gender", e.target.value)}>
                <option value="">Select…</option>
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="DIVERSE">Diverse</option>
                <option value="OTHER">Other</option>
              </Select>
            </div>
            <Select label="Preferred pronouns" id="f-preferredPronouns" value={form.preferredPronouns} onChange={(e) => set("preferredPronouns", e.target.value)}>
              <option value="">Prefer not to say</option>
              <option value="She/Her">She/Her</option>
              <option value="He/Him">He/Him</option>
              <option value="They/Them">They/Them</option>
            </Select>
            <Select label="Māori / Pacifica status *" {...fieldProps("maoriPacificaStatus")} value={form.maoriPacificaStatus} onChange={(e) => set("maoriPacificaStatus", e.target.value)}>
              <option value="">Select…</option>
              <option value="NEITHER">Neither</option>
              <option value="MAORI">Māori</option>
              <option value="PACIFICA">Pacifica</option>
              <option value="BOTH">Both</option>
            </Select>

            {form.category === "DOMESTIC" && (
              <Select
                label="Are you a New Zealand citizen? *"
                {...fieldProps("isNzCitizen")}
                value={form.isNzCitizen}
                onChange={(e) => set("isNzCitizen", e.target.value as FormState["isNzCitizen"])}
              >
                <option value="">Select…</option>
                <option value="YES">Yes</option>
                <option value="NO">No</option>
              </Select>
            )}
            {form.category === "DOMESTIC" && form.isNzCitizen === "NO" && (
              <>
                <Select label="Residency status *" {...fieldProps("residencyStatus")} value={form.residencyStatus} onChange={(e) => set("residencyStatus", e.target.value)}>
                  <option value="">Select…</option>
                  {RESIDENCY_STATUS_KEYS.map((key) => (
                    <option key={key} value={key}>{RESIDENCY_STATUS_LABELS[key]}</option>
                  ))}
                </Select>
                {form.residencyStatus === "OTHER" && (
                  <Input label="Please describe your residency status *" {...fieldProps("residencyStatusDetails")} value={form.residencyStatusDetails} onChange={(e) => set("residencyStatusDetails", e.target.value)} />
                )}
              </>
            )}
            {(form.category !== "DOMESTIC" || form.isNzCitizen === "NO") && (
              <Select label="Country of citizenship *" {...fieldProps("citizenshipCountry")} value={form.citizenshipCountry} onChange={(e) => set("citizenshipCountry", e.target.value)}>
                <option value="">Select…</option>
                {PRIORITY_COUNTRIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
                <option disabled>──────────</option>
                {COUNTRIES.slice(PRIORITY_COUNTRIES.length).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            )}

            <UploadOrLater
              name="citizenshipProof"
              label="Citizenship / residency proof"
              hint="Passport, birth certificate, whakapapa, or refugee documentation. A PDF or a clear, well-lit photo (JPG or PNG) · Max 10MB."
              accept={CITIZENSHIP_PROOF_ACCEPT}
              file={citizenshipProof}
              onSelect={(e) => handleFileSelect(e, setCitizenshipProof, "citizenshipProof", CITIZENSHIP_PROOF_MIME_TYPES)}
              later={citizenshipLater}
              setLater={(later) => {
                setCitizenshipLater(later);
                setErrors(({ citizenshipProof: _ignored, ...rest }) => rest);
                setFileErrors((prev) => ({ ...prev, citizenshipProof: undefined }));
              }}
              laterButton="I'll send my proof later"
              laterBody="We'll add “Upload your citizenship or residency proof” to your tasks in the student portal, so you can upload it once you have it."
              error={errors.citizenshipProof ?? fileErrors.citizenshipProof}
              savedName={savedFiles.citizenshipProof?.filename}
            />
          </div>
        )}

        {stepKey === "contact" && (
          <div className="flex flex-col gap-4">
            <Input label="Phone" type="tel" id="f-phone" inputMode="tel" autoComplete="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
            <p className="text-[11px] font-semibold uppercase tracking-widest mt-2" style={{ color: "#999" }}>Permanent Address</p>
            <Input label="Street address *" {...fieldProps("address")} autoComplete="street-address" value={form.address} onChange={(e) => set("address", e.target.value)} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="Suburb *" {...fieldProps("suburb")} value={form.suburb} onChange={(e) => set("suburb", e.target.value)} />
              <Input label="City *" {...fieldProps("city")} autoComplete="address-level2" value={form.city} onChange={(e) => set("city", e.target.value)} />
              <Input label="Postcode *" {...fieldProps("postcode")} autoComplete="postal-code" value={form.postcode} onChange={(e) => set("postcode", e.target.value)} />
              <Input label="Country *" {...fieldProps("country")} autoComplete="country-name" value={form.country} onChange={(e) => set("country", e.target.value)} />
            </div>
            <label className="flex items-center gap-2 text-sm mt-2">
              <input type="checkbox" checked={form.useAlternativeAddress} onChange={(e) => set("useAlternativeAddress", e.target.checked)} />
              I have an alternative postal address
            </label>
            {form.useAlternativeAddress && (
              <div className="flex flex-col gap-3 mt-1">
                <Input label="Street address" {...fieldProps("alternativeAddress")} value={form.alternativeAddress} onChange={(e) => set("alternativeAddress", e.target.value)} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input label="Suburb" id="f-alternativeSuburb" value={form.alternativeSuburb} onChange={(e) => set("alternativeSuburb", e.target.value)} />
                  <Input label="City" {...fieldProps("alternativeCity")} value={form.alternativeCity} onChange={(e) => set("alternativeCity", e.target.value)} />
                  <Input label="Postcode" id="f-alternativePostcode" value={form.alternativePostcode} onChange={(e) => set("alternativePostcode", e.target.value)} />
                  <Input label="Country" {...fieldProps("alternativeCountry")} value={form.alternativeCountry} onChange={(e) => set("alternativeCountry", e.target.value)} />
                </div>
              </div>
            )}
          </div>
        )}

        {stepKey === "education" && (
          <div className="flex flex-col gap-5">
            <div>
              <p className="text-sm font-semibold text-text mb-2">Have you completed any tertiary education? *</p>
              <div className="flex gap-3">
                <label className="flex items-center gap-2 text-sm"><input type="radio" name="tertiary" checked={form.hasCompletedTertiaryStudy} onChange={() => set("hasCompletedTertiaryStudy", true)} /> Yes</label>
                <label className="flex items-center gap-2 text-sm"><input type="radio" name="tertiary" checked={!form.hasCompletedTertiaryStudy} onChange={() => set("hasCompletedTertiaryStudy", false)} /> No</label>
              </div>
            </div>
            <Input
              label="National Student Number (NSN)"
              id="f-nationalStudentNumber"
              value={form.nationalStudentNumber}
              onChange={(e) => set("nationalStudentNumber", e.target.value)}
            />

            <div id="f-educationHistory">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-widest" style={{ color: "#999" }}>Education History *</p>
                  <p className="text-xs text-text-muted mt-0.5">Please list all courses taken.</p>
                </div>
                <button type="button" onClick={addEducationEntry} className="text-xs font-semibold px-2 py-1.5" style={{ color: "#114E3B" }}>+ Add entry</button>
              </div>
              {form.educationHistory.length === 0 && <p className="text-xs text-text-muted">Please add at least one entry.</p>}
              <div className="flex flex-col gap-3">
                {form.educationHistory.map((entry, i) => {
                  const isSaved = savedEducationIndices.has(i);
                  if (isSaved) {
                    return (
                      <div key={i} className="p-4 rounded-lg flex items-center justify-between gap-3" style={{ backgroundColor: "#F8F8F6", border: "1px solid rgba(0,0,0,0.06)" }}>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate" style={{ color: "#222" }}>
                            {entry.institutionName || "Untitled institution"}
                            <span className="ml-2 text-xs font-normal" style={{ color: "#888" }}>
                              {entry.level === "SECONDARY" ? "Secondary" : "Tertiary"}
                            </span>
                          </p>
                          <p className="text-xs truncate" style={{ color: "#888" }}>
                            {[entry.country, entry.qualification, [entry.yearStarted, entry.yearCompleted].filter(Boolean).join("–")].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                        <div className="flex gap-3 flex-shrink-0">
                          <button type="button" onClick={() => editEducationEntry(i)} className="text-xs font-semibold" style={{ color: "#114E3B" }}>Edit</button>
                          <button type="button" onClick={() => removeEducationEntry(i)} className="text-xs" style={{ color: "#c0392b" }}>Remove</button>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div key={i} className="p-4 rounded-lg flex flex-col gap-2" style={{ backgroundColor: "#F8F8F6", border: "1px solid rgba(0,0,0,0.06)" }}>
                      <div className="flex items-center justify-between">
                        <Select aria-label={`Level for entry ${i + 1}`} value={entry.level} onChange={(e) => updateEducationEntry(i, "level", e.target.value)} className="w-40">
                          <option value="SECONDARY">Secondary</option>
                          <option value="TERTIARY">Tertiary</option>
                        </Select>
                        <button type="button" onClick={() => removeEducationEntry(i)} className="text-xs" style={{ color: "#c0392b" }}>Remove</button>
                      </div>
                      <Input label="Institution name" id={`f-edu-${i}-institution`} value={entry.institutionName} onChange={(e) => updateEducationEntry(i, "institutionName", e.target.value)} />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <Input label="Country" id={`f-edu-${i}-country`} value={entry.country} onChange={(e) => updateEducationEntry(i, "country", e.target.value)} />
                        <Input label="Qualification" id={`f-edu-${i}-qualification`} value={entry.qualification} onChange={(e) => updateEducationEntry(i, "qualification", e.target.value)} />
                        <Input label="Year started" id={`f-edu-${i}-started`} type="number" inputMode="numeric" value={entry.yearStarted} onChange={(e) => updateEducationEntry(i, "yearStarted", e.target.value)} />
                        <Input label="Year completed" id={`f-edu-${i}-completed`} type="number" inputMode="numeric" value={entry.yearCompleted} onChange={(e) => updateEducationEntry(i, "yearCompleted", e.target.value)} />
                      </div>
                      <div className="flex justify-end mt-1">
                        <Button size="sm" type="button" onClick={() => saveEducationEntry(i)}>Save</Button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <FieldError name="educationHistory" message={errors.educationHistory} />
            </div>

            <UploadOrLater
              name="transcript"
              label="Academic transcript"
              hint="Your most recent academic record, e.g. your NCEA Record of Achievement or university transcript. If you have more than one, combine them into a single file. PDF or Word · Max 10MB."
              accept=".pdf,.doc,.docx"
              file={transcript}
              onSelect={(e) => handleFileSelect(e, setTranscript, "transcript", DOC_ONLY_UPLOAD_TYPES)}
              later={transcriptLater}
              setLater={(later) => {
                setTranscriptLater(later);
                setErrors(({ transcript: _ignored, ...rest }) => rest);
                setFileErrors((prev) => ({ ...prev, transcript: undefined }));
              }}
              laterButton="I'll submit my transcript later"
              laterBody="We'll add “Upload your academic transcript” to your tasks in the student portal, so you can upload it once you have it."
              error={errors.transcript ?? fileErrors.transcript}
              savedName={savedFiles.transcript?.filename}
            />
          </div>
        )}

        {stepKey === "english" && (
          <div className="flex flex-col gap-4">
            <Select label="English proficiency status *" {...fieldProps("englishProficiencyStatus")} value={form.englishProficiencyStatus} onChange={(e) => set("englishProficiencyStatus", e.target.value)}>
              <option value="">Select…</option>
              <option value="FIRST_LANGUAGE">English is my first language</option>
              <option value="IELTS_BOOKED">I have booked an IELTS test</option>
              <option value="IELTS_CERTIFIED">I hold an IELTS certificate</option>
              <option value="HANDBOOK_MET">I meet a Student Handbook requirement</option>
            </Select>
            {form.englishProficiencyStatus === "IELTS_BOOKED" && (
              <Input label="IELTS test date *" type="date" {...fieldProps("ieltsTestDate")} value={form.ieltsTestDate} onChange={(e) => set("ieltsTestDate", e.target.value)} />
            )}
            {form.englishProficiencyStatus === "IELTS_CERTIFIED" && (
              <div id="f-ieltsCertificate">
                <label htmlFor="f-ieltsCertificate-input" className="text-sm font-semibold text-text mb-1.5 block">IELTS certificate *</label>
                <p className="text-xs text-text-muted mb-2">PDF only · Max 10MB. Certificate must have been issued within the last 2 years.</p>
                <input
                  id="f-ieltsCertificate-input"
                  type="file"
                  onChange={(e) => handleFileSelect(e, setIeltsCertificate, "ieltsCertificate", PDF_ONLY_UPLOAD_TYPES)}
                  accept=".pdf"
                  aria-invalid={errors.ieltsCertificate || fileErrors.ieltsCertificate ? true : undefined}
                  className="text-sm"
                />
                {ieltsCertificate && !fileErrors.ieltsCertificate && <p className="text-xs mt-1" style={{ color: "#114E3B" }}>Selected: {ieltsCertificate.name}</p>}
                {!ieltsCertificate && savedFiles.ieltsCertificate && <p className="text-xs mt-1" style={{ color: "#114E3B" }}>Saved with your application: {savedFiles.ieltsCertificate.filename}</p>}
                <FieldError name="ieltsCertificate" message={errors.ieltsCertificate ?? fileErrors.ieltsCertificate} />
              </div>
            )}
            {form.englishProficiencyStatus === "HANDBOOK_MET" && (
              <Textarea label="Please provide details *" rows={3} {...fieldProps("englishProficiencyDetails")} value={form.englishProficiencyDetails} onChange={(e) => set("englishProficiencyDetails", e.target.value)} />
            )}
          </div>
        )}

        {stepKey === "support" && (
          <div className="flex flex-col gap-5">
            <p className="text-sm text-text-muted -mt-2">
              Your answers here are confidential and are only seen by the admissions team. Answering &ldquo;Yes&rdquo; doesn&apos;t mean your application won&apos;t be considered.
            </p>
            <div>
              <p className="text-sm font-semibold text-text mb-2">Do you have a disability or learning support need? *</p>
              <div className="flex gap-3">
                <label className="flex items-center gap-2 text-sm"><input type="radio" name="disability" checked={form.hasDisabilitySupportNeed} onChange={() => set("hasDisabilitySupportNeed", true)} /> Yes</label>
                <label className="flex items-center gap-2 text-sm"><input type="radio" name="disability" checked={!form.hasDisabilitySupportNeed} onChange={() => set("hasDisabilitySupportNeed", false)} /> No</label>
              </div>
              {form.hasDisabilitySupportNeed && (
                <div className="mt-3">
                  <Input label="Please provide details *" {...fieldProps("disabilitySupportCategory")} value={form.disabilitySupportCategory} onChange={(e) => set("disabilitySupportCategory", e.target.value)} />
                </div>
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-text mb-2">Do you have any criminal convictions? *</p>
              <div className="flex gap-3">
                <label className="flex items-center gap-2 text-sm"><input type="radio" name="conviction" checked={form.hasCriminalConviction} onChange={() => set("hasCriminalConviction", true)} /> Yes</label>
                <label className="flex items-center gap-2 text-sm"><input type="radio" name="conviction" checked={!form.hasCriminalConviction} onChange={() => { set("hasCriminalConviction", false); set("criminalConvictionDetails", ""); }} /> No</label>
              </div>
              {form.hasCriminalConviction && (
                <div className="mt-3">
                  <Textarea label="Please provide details *" rows={3} {...fieldProps("criminalConvictionDetails")} value={form.criminalConvictionDetails} onChange={(e) => set("criminalConvictionDetails", e.target.value)} />
                </div>
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-text mb-2">Do you have any pending legal proceedings? *</p>
              <div className="flex gap-3">
                <label className="flex items-center gap-2 text-sm"><input type="radio" name="proceedings" checked={form.hasPendingLegalProceedings} onChange={() => set("hasPendingLegalProceedings", true)} /> Yes</label>
                <label className="flex items-center gap-2 text-sm"><input type="radio" name="proceedings" checked={!form.hasPendingLegalProceedings} onChange={() => { set("hasPendingLegalProceedings", false); set("pendingLegalProceedingsDetails", ""); }} /> No</label>
              </div>
              {form.hasPendingLegalProceedings && (
                <div className="mt-3">
                  <Textarea label="Please provide details *" rows={3} {...fieldProps("pendingLegalProceedingsDetails")} value={form.pendingLegalProceedingsDetails} onChange={(e) => set("pendingLegalProceedingsDetails", e.target.value)} />
                </div>
              )}
            </div>
          </div>
        )}

        {stepKey === "integrity" && (
          <div className="flex flex-col gap-5">
            <div>
              <p className="text-sm font-semibold text-text mb-2">Have you had any prior academic issues? *</p>
              <div className="flex gap-3">
                <label className="flex items-center gap-2 text-sm"><input type="radio" name="academicIssues" checked={form.hasPriorAcademicIssues} onChange={() => set("hasPriorAcademicIssues", true)} /> Yes</label>
                <label className="flex items-center gap-2 text-sm"><input type="radio" name="academicIssues" checked={!form.hasPriorAcademicIssues} onChange={() => { set("hasPriorAcademicIssues", false); set("priorAcademicIssuesDetails", ""); }} /> No</label>
              </div>
              {form.hasPriorAcademicIssues && (
                <div className="mt-3">
                  <Textarea label="Please provide details *" rows={3} {...fieldProps("priorAcademicIssuesDetails")} value={form.priorAcademicIssuesDetails} onChange={(e) => set("priorAcademicIssuesDetails", e.target.value)} />
                </div>
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-text mb-2">Have any complaints been made against you by students or institutions? *</p>
              <div className="flex gap-3">
                <label className="flex items-center gap-2 text-sm"><input type="radio" name="complaints" checked={form.hasPriorComplaints} onChange={() => set("hasPriorComplaints", true)} /> Yes</label>
                <label className="flex items-center gap-2 text-sm"><input type="radio" name="complaints" checked={!form.hasPriorComplaints} onChange={() => { set("hasPriorComplaints", false); set("priorComplaintsDetails", ""); }} /> No</label>
              </div>
              {form.hasPriorComplaints && (
                <div className="mt-3">
                  <Textarea label="Please provide details *" rows={3} {...fieldProps("priorComplaintsDetails")} value={form.priorComplaintsDetails} onChange={(e) => set("priorComplaintsDetails", e.target.value)} />
                </div>
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-text mb-2">Have you ever faced allegations of academic dishonesty? *</p>
              <div className="flex gap-3">
                <label className="flex items-center gap-2 text-sm"><input type="radio" name="dishonesty" checked={form.hasDishonestyAllegations} onChange={() => set("hasDishonestyAllegations", true)} /> Yes</label>
                <label className="flex items-center gap-2 text-sm"><input type="radio" name="dishonesty" checked={!form.hasDishonestyAllegations} onChange={() => { set("hasDishonestyAllegations", false); set("dishonestyAllegationsDetails", ""); }} /> No</label>
              </div>
              {form.hasDishonestyAllegations && (
                <div className="mt-3">
                  <Textarea label="Please provide details *" rows={3} {...fieldProps("dishonestyAllegationsDetails")} value={form.dishonestyAllegationsDetails} onChange={(e) => set("dishonestyAllegationsDetails", e.target.value)} />
                </div>
              )}
            </div>
          </div>
        )}

        {stepKey === "experience" && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-text-muted">This section is optional — complete it if you have prior exposure to chiropractic care.</p>
            <div id="f-chiropracticExperience" className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-widest" style={{ color: "#999" }}>Chiropractic Experience</p>
                <button type="button" onClick={addExperienceEntry} className="text-xs font-semibold px-2 py-1.5" style={{ color: "#114E3B" }}>+ Add entry</button>
              </div>
              {form.chiropracticExperience.length === 0 && <p className="text-xs text-text-muted">No entries added yet.</p>}
              {form.chiropracticExperience.map((entry, i) => (
                <div key={i} className="p-4 rounded-lg flex flex-col gap-2" style={{ backgroundColor: "#F8F8F6", border: "1px solid rgba(0,0,0,0.06)" }}>
                  <div className="flex items-center justify-between gap-3">
                    <Select aria-label={`Experience type for entry ${i + 1}`} value={entry.status} onChange={(e) => updateExperienceEntry(i, "status", e.target.value)} className="w-44">
                      <option value="OBSERVING">Observing</option>
                      <option value="UNDER_CARE">Under care</option>
                    </Select>
                    <button type="button" onClick={() => removeExperienceEntry(i)} className="text-xs" style={{ color: "#c0392b" }}>Remove</button>
                  </div>
                  <Input label="Chiropractor name" id={`f-exp-${i}-name`} value={entry.chiropractorName} onChange={(e) => updateExperienceEntry(i, "chiropractorName", e.target.value)} />
                </div>
              ))}
              <FieldError name="chiropracticExperience" message={errors.chiropracticExperience} />
            </div>
            <div id="f-recommendationLetter">
              <label htmlFor="f-recommendationLetter-input" className="text-sm font-semibold text-text mb-1.5 block">Chiropractor recommendation letter</label>
              <p className="text-xs text-text-muted mb-2">Optional. PDF or Word document · Max 10MB.</p>
              <input
                id="f-recommendationLetter-input"
                type="file"
                onChange={(e) => handleFileSelect(e, setRecommendationLetter, "recommendationLetter", DOC_ONLY_UPLOAD_TYPES)}
                accept=".pdf,.doc,.docx"
                className="text-sm"
              />
              {recommendationLetter && !fileErrors.recommendationLetter && <p className="text-xs mt-1" style={{ color: "#114E3B" }}>Selected: {recommendationLetter.name}</p>}
              {!recommendationLetter && savedFiles.recommendationLetter && <p className="text-xs mt-1" style={{ color: "#114E3B" }}>Saved with your application: {savedFiles.recommendationLetter.filename}</p>}
              <FieldError name="recommendationLetter" message={errors.recommendationLetter ?? fileErrors.recommendationLetter} />
            </div>
          </div>
        )}

        {stepKey === "statement" && (
          <div className="flex flex-col gap-2">
            <Textarea
              label="Tell us about yourself and your motivation to study chiropractic *"
              rows={10}
              {...fieldProps("personalStatement")}
              value={form.personalStatement}
              onChange={(e) => set("personalStatement", e.target.value)}
              placeholder="Around 250 words…"
            />
            <div className="flex justify-between text-xs">
              <span className="text-text-muted">250 words max.</span>
              <span style={{ color: wordCount > 250 ? "#c0392b" : "#aaa" }}>{wordCount} / 250</span>
            </div>
          </div>
        )}

        {stepKey === "general" && (
          <div className="flex flex-col gap-4">
            <Select label="How did you hear about NZCC? *" {...fieldProps("referralSource")} value={form.referralSource} onChange={(e) => set("referralSource", e.target.value)}>
              <option value="">Select…</option>
              <option value="ADVERTISEMENT">Advertisement</option>
              <option value="CAREER_FAIR">Career fair</option>
              <option value="ADVISOR">Advisor</option>
              <option value="INTERNET">Internet</option>
              <option value="EXPO">Expo</option>
              <option value="SOCIAL_MEDIA">Social media</option>
              <option value="CHIROPRACTOR">A chiropractor</option>
              <option value="NZCC_ALUMNUS">NZCC alumnus</option>
              <option value="FRIEND_FAMILY">Friend or family</option>
              <option value="FACULTY_STAFF">Faculty or staff</option>
              <option value="OTHER">Other</option>
            </Select>

            <p className="text-[11px] font-semibold uppercase tracking-widest mt-2" style={{ color: "#999" }}>Next of Kin (optional)</p>
            <Input label="Full name" id="f-guardianName" value={form.guardianName} onChange={(e) => set("guardianName", e.target.value)} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="Email" type="email" id="f-guardianEmail" inputMode="email" value={form.guardianEmail} onChange={(e) => set("guardianEmail", e.target.value)} />
              <Input label="Phone" type="tel" id="f-guardianPhone" inputMode="tel" value={form.guardianPhone} onChange={(e) => set("guardianPhone", e.target.value)} />
            </div>
            <Input label="Relationship" id="f-guardianRelation" value={form.guardianRelation} onChange={(e) => set("guardianRelation", e.target.value)} />
          </div>
        )}

        {stepKey === "final" && (
          <div className="flex flex-col gap-4">
            <div className="p-4 rounded-lg text-sm" style={{ backgroundColor: "#F8F8F6" }}>
              <p className="font-semibold mb-1">Privacy Act Notice</p>
              <p className="text-text-muted text-xs">
                Information collected in this application is used solely for the purpose of assessing your enrolment
                and will be handled in accordance with the Privacy Act 2020.
              </p>
            </div>
            <div className="p-4 rounded-lg text-sm" style={{ backgroundColor: "#F8F8F6" }}>
              <p className="font-semibold mb-1">Student Handbook</p>
              <p className="text-text-muted text-xs">
                By submitting this application, you confirm that you have reviewed the{" "}
                <a
                  href="https://chiropractic.ac.nz/wp-content/uploads/NZCC_260805_Student-Handbook-2026.pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                  style={{ color: "#114E3B" }}
                >
                  NZCC Student Handbook
                </a>{" "}
                and agree to abide by its policies if enrolled.
              </p>
            </div>
            <div id="f-declarationAccepted">
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.declarationAccepted}
                  onChange={(e) => set("declarationAccepted", e.target.checked)}
                  aria-invalid={errors.declarationAccepted ? true : undefined}
                  className="mt-0.5"
                />
                I declare that the information provided in this application is true and complete to the best of my knowledge. *
              </label>
              <FieldError name="declarationAccepted" message={errors.declarationAccepted} />
            </div>
            <Input
              label="Digital signature — type your full legal name *"
              {...fieldProps("declarationSignatureName")}
              value={form.declarationSignatureName}
              onChange={(e) => set("declarationSignatureName", e.target.value)}
            />
          </div>
        )}

        {(errorCount > 0 || error) && (
          <p role="alert" className="text-sm text-red-flag bg-red-flag/5 border border-red-flag/20 rounded-lg px-3 py-2 mt-5">
            {error || (errorCount === 1 ? "Please fix the highlighted field above." : `Please fix the ${errorCount} highlighted fields above.`)}
          </p>
        )}

        {submitProgress !== null && (
          <div className="mt-5 rounded-lg px-4 py-3" style={{ backgroundColor: "#F8F8F6", border: "1px solid rgba(17,78,59,0.15)" }}>
            <UploadProgress
              progress={submitProgress}
              fileName={citizenshipProof || ieltsCertificate || recommendationLetter || transcript ? "your application and documents" : "your application"}
              processingLabel={isSaving ? "Saving your application…" : "Creating your account…"}
            />
          </div>
        )}

        <div className="flex items-center justify-between gap-3 mt-8">
          <Button variant="ghost" type="button" onClick={back} disabled={step === 0 || isLoading || isSaving}>Back</Button>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <Button variant="secondary" type="button" onClick={saveAndExit} isLoading={isSaving} disabled={isLoading}>
                Save &amp; exit
              </Button>
            )}
            {step === STEPS.length - 1 ? (
              <Button type="button" onClick={handleSubmit} isLoading={isLoading} disabled={isSaving}>Submit Application</Button>
            ) : (
              <Button type="button" onClick={next} disabled={isSaving}>Next</Button>
            )}
          </div>
        </div>
        {step > 0 && (
          <p className="text-[11px] text-center mt-4" style={{ color: "#aaa" }}>
            Need a break? <strong>Save &amp; exit</strong> saves your application online so you can finish it on any device.
            {draftAuth && (
              <>
                {" "}
                <button type="button" onClick={startOver} className="underline">Start over</button>
              </>
            )}
          </p>
        )}
      </StepShell>
    </div>
  );
}
