import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { TRANSCRIPT_TASK, CITIZENSHIP_PROOF_TASK, CITIZENSHIP_PROOF_ACCEPT, CITIZENSHIP_PROOF_MIME_TYPES } from "@/lib/signupLaterTasks";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Badge } from "@/components/ui/Badge";
import { FileIcon, formatFileSize } from "@/components/shared/FileIcon";
import { ChecklistUploadButton } from "./ChecklistUploadButton";
import { StudentUploadButton, type UploadTypeOption } from "./StudentUploadButton";

type ItemState = "missing" | "uploaded" | "review" | "verified" | "rejected";

interface ChecklistItem {
  key: string;
  label: string;
  hint: string;
  required: boolean;
  state: ItemState;
  note?: string | null;
  upload?: { documentType: string; accept: string; mimeTypes: string[]; typeHint: string };
  link?: { href: string; label: string };
}

const PDF = { accept: ".pdf", mimeTypes: ["application/pdf"], typeHint: "PDF" };
const PDF_OR_IMAGE = { accept: CITIZENSHIP_PROOF_ACCEPT, mimeTypes: CITIZENSHIP_PROOF_MIME_TYPES, typeHint: "PDF, JPG or PNG" };
const PDF_OR_WORD = {
  accept: ".pdf,.doc,.docx",
  mimeTypes: [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ],
  typeHint: "PDF or Word",
};

const STATE_DISPLAY: Record<ItemState, { label: string; variant: "muted" | "gold" | "green" | "red" | "blue" }> = {
  missing: { label: "Not uploaded", variant: "muted" },
  uploaded: { label: "Uploaded — not submitted", variant: "blue" },
  review: { label: "Under review", variant: "gold" },
  verified: { label: "Accepted", variant: "green" },
  rejected: { label: "Needs replacing", variant: "red" },
};

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  CITIZENSHIP_PROOF: "Citizenship / residency proof",
  ACADEMIC_TRANSCRIPT: "Academic transcript",
  IELTS_CERTIFICATE: "IELTS certificate",
  CHIROPRACTOR_RECOMMENDATION: "Recommendation letter",
  TASK_SUBMISSION: "Task upload",
  OFFER_CONDITION_EVIDENCE: "Offer condition evidence",
  GENERAL: "Other document",
};

// Name | Type | Size | Date | Status | Actions, on wider screens.
const GRID = "md:grid md:items-center md:gap-4 md:grid-cols-[minmax(0,2.4fr)_minmax(0,1.4fr)_72px_104px_150px_48px]";

function documentState(status: string | undefined): ItemState {
  if (!status) return "missing";
  if (status === "VERIFIED") return "verified";
  if (status === "REJECTED") return "rejected";
  return "review";
}

function formatDate(date: Date) {
  return new Date(date).toLocaleDateString("en-NZ", { day: "numeric", month: "short", year: "numeric" });
}

export default async function DocumentsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const application = await prisma.application.findUnique({
    where: { studentId: session.user.id },
    include: {
      documents: { where: { uploadedByStaffId: null }, orderBy: { uploadedAt: "desc" }, include: { task: { select: { title: true } } } },
      tasks: {
        where: { audience: "STUDENT", requiresDocument: true },
        orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
        include: { documents: { orderBy: { uploadedAt: "desc" }, take: 1 } },
      },
    },
  });

  if (!application) return <div className="p-8 text-text-muted">Application not found.</div>;

  // Files the admissions team has chosen to share with this student.
  const sharedDocuments = await prisma.document.findMany({
    where: { applicationId: application.id, uploadedByStaffId: { not: null }, publishedToStudent: true },
    orderBy: { publishedAt: "desc" },
    select: { id: true, filename: true, storageKey: true, description: true, publishedAt: true, uploadedAt: true, sizeBytes: true, mimeType: true },
  });

  // Latest application-level upload of each type (documents are newest first).
  const latestByType = new Map<string, (typeof application.documents)[number]>();
  for (const doc of application.documents) {
    if (!doc.taskId && !doc.offerConditionId && !latestByType.has(doc.documentType)) latestByType.set(doc.documentType, doc);
  }

  function applicationItem(documentType: string, label: string, hint: string, required: boolean, format: typeof PDF): ChecklistItem {
    const latest = latestByType.get(documentType);
    const state = documentState(latest?.status);
    return {
      key: documentType,
      label,
      hint,
      required,
      state,
      note: state === "rejected" ? latest?.verificationNote : null,
      upload:
        state === "missing" || state === "rejected"
          ? { documentType, accept: format.accept, mimeTypes: format.mimeTypes, typeHint: format.typeHint }
          : undefined,
    };
  }

  // If they chose to send these later, the matching task covers them instead.
  const citizenshipViaTask = !latestByType.has("CITIZENSHIP_PROOF") && application.tasks.some((t) => t.title === CITIZENSHIP_PROOF_TASK.title);
  const transcriptViaTask = !latestByType.has("ACADEMIC_TRANSCRIPT") && application.tasks.some((t) => t.title === TRANSCRIPT_TASK.title);
  const needsIelts = application.englishProficiencyStatus === "IELTS_CERTIFIED";

  const items: ChecklistItem[] = [
    ...(citizenshipViaTask
      ? []
      : [applicationItem(
          "CITIZENSHIP_PROOF",
          "Citizenship / residency proof",
          "Your passport, birth certificate, whakapapa or refugee documentation. A PDF or a clear, well-lit photo (JPG or PNG).",
          true,
          PDF_OR_IMAGE
        )]),
    ...(transcriptViaTask
      ? []
      : [applicationItem(
          "ACADEMIC_TRANSCRIPT",
          "Academic transcript",
          "Your most recent academic record, e.g. NCEA Record of Achievement or university transcript. PDF or Word document.",
          true,
          PDF_OR_WORD
        )]),
    ...(needsIelts ? [applicationItem("IELTS_CERTIFICATE", "IELTS certificate", "Issued within the last 2 years. PDF only.", true, PDF)] : []),
    ...application.tasks.map((task): ChecklistItem => {
      const latest = task.documents[0];
      const state: ItemState =
        task.status === "APPROVED" ? "verified"
        : task.status === "REJECTED" ? "rejected"
        : task.status === "SUBMITTED" ? "review"
        : latest ? "uploaded"
        : "missing";
      return {
        key: task.id,
        label: task.title,
        hint: task.documentInstructions || "Upload this from the task page.",
        required: task.isRequired,
        state,
        note: state === "rejected" ? task.reviewNote ?? latest?.verificationNote : null,
        link:
          state === "verified" || state === "review"
            ? undefined
            : { href: `/tasks/${task.id}`, label: state === "rejected" ? "Replace" : state === "uploaded" ? "Submit task" : "Upload" },
      };
    }),
  ];

  // Only what's still needed is listed: anything sent (under review or accepted) drops off.
  const stillNeeded = items.filter((i) => i.required && i.state !== "review" && i.state !== "verified");

  // Types offered in the + Upload window. Ones still needed come first.
  const typeOptions: UploadTypeOption[] = [
    ...(citizenshipViaTask ? [] : [{ value: "CITIZENSHIP_PROOF", label: "Citizenship / residency proof", accept: PDF_OR_IMAGE.accept, typeHint: PDF_OR_IMAGE.typeHint }]),
    ...(transcriptViaTask ? [] : [{ value: "ACADEMIC_TRANSCRIPT", label: "Academic transcript", accept: PDF_OR_WORD.accept, typeHint: "PDF or Word document" }]),
    ...(needsIelts ? [{ value: "IELTS_CERTIFICATE", label: "IELTS certificate", accept: PDF.accept, typeHint: "PDF" }] : []),
    { value: "CHIROPRACTOR_RECOMMENDATION", label: "Chiropractor recommendation letter (optional)", accept: PDF_OR_WORD.accept, typeHint: "PDF or Word document" },
    { value: "GENERAL", label: "Something else", accept: PDF_OR_WORD.accept, typeHint: "PDF or Word document" },
  ];
  const defaultType = stillNeeded.find((i) => i.upload)?.upload?.documentType ?? "GENERAL";

  // One file list: what the student sent and what NZCC shared, newest first.
  const files = [
    ...application.documents.map((doc) => {
      const display = STATE_DISPLAY[documentState(doc.status)];
      return {
        id: doc.id,
        filename: doc.filename,
        mimeType: doc.mimeType,
        sizeBytes: doc.sizeBytes,
        storageKey: doc.storageKey,
        date: doc.uploadedAt,
        type: doc.task?.title ?? (doc.documentType === "GENERAL" && doc.description ? doc.description : DOCUMENT_TYPE_LABELS[doc.documentType] ?? "Other document"),
        badge: display,
        note: doc.status === "REJECTED" ? doc.verificationNote : null,
      };
    }),
    ...sharedDocuments.map((doc) => ({
      id: doc.id,
      filename: doc.filename,
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
      storageKey: doc.storageKey,
      date: doc.publishedAt ?? doc.uploadedAt,
      type: doc.description ? `From NZCC · ${doc.description}` : "From NZCC",
      badge: { label: "Shared with you", variant: "green" as const },
      note: null,
    })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime());

  return (
    <div className="px-4 sm:px-8 py-6 sm:py-8 max-w-5xl">
      <div className="flex items-start justify-between gap-4 flex-wrap mb-6">
        <div>
          <p className="text-xs font-semibold tracking-widest uppercase text-text-muted mb-1">Secure Storage</p>
          <h1 className="font-serif text-3xl text-text mb-2">My Documents</h1>
          <p className="text-sm text-text-muted max-w-xl">
            Everything you&apos;ve sent us, and files we&apos;ve shared with you. Only you and the admissions team can see these files.
          </p>
        </div>
        <StudentUploadButton options={typeOptions} defaultType={defaultType} />
      </div>

      {/* Still needed: only required documents not yet sent */}
      {stillNeeded.length > 0 && (
        <section className="mb-6" aria-labelledby="needed-heading">
          <div className="flex items-center gap-2 mb-3">
            <h2 id="needed-heading" className="text-[11px] font-semibold uppercase tracking-widest" style={{ color: "#8a6416" }}>
              Still needed
            </h2>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: "rgba(199,154,59,0.15)", color: "#8a6416" }}>
              {stillNeeded.length}
            </span>
          </div>
          <div className="flex flex-col gap-3">
            {stillNeeded.map((item) => {
              const display = STATE_DISPLAY[item.state];
              return (
                <div
                  key={item.key}
                  className="bg-white rounded-2xl shadow-sm px-5 py-4 flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-4"
                  style={{ borderLeft: "3px solid #C79A3B" }}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold" style={{ color: "#222" }}>{item.label}</p>
                      <Badge variant={display.variant}>{display.label}</Badge>
                    </div>
                    <p className="text-xs mt-0.5" style={{ color: "#888" }}>{item.hint}</p>
                    {item.note && (
                      <p className="text-xs mt-1.5 px-2.5 py-1.5 rounded-md" style={{ color: "#c0392b", backgroundColor: "rgba(192,57,43,0.06)" }}>
                        Admissions feedback: {item.note}
                      </p>
                    )}
                  </div>
                  <div className="flex-shrink-0">
                    {item.upload && (
                      <ChecklistUploadButton
                        documentType={item.upload.documentType}
                        accept={item.upload.accept}
                        allowedMimeTypes={item.upload.mimeTypes}
                        typeHint={item.upload.typeHint}
                        label={item.state === "rejected" ? "Replace" : "Upload"}
                      />
                    )}
                    {item.link && (
                      <Link
                        href={item.link.href}
                        className="inline-block text-xs font-semibold px-3 py-1.5 rounded-lg transition-opacity hover:opacity-90"
                        style={{ backgroundColor: "#114E3B", color: "#fff" }}
                      >
                        {item.link.label}
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* File browser */}
      <section aria-labelledby="files-heading">
        <h2 id="files-heading" className="text-[11px] font-semibold uppercase tracking-widest mb-3" style={{ color: "#999" }}>
          All files
          <span className="ml-2 font-normal normal-case tracking-normal" style={{ color: "#bbb" }}>{files.length}</span>
        </h2>
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
          {files.length === 0 ? (
            <div className="px-5 py-16 text-center">
              <p className="text-sm" style={{ color: "#888" }}>No documents yet.</p>
              <p className="text-xs mt-1" style={{ color: "#aaa" }}>Use + Upload to send us a file.</p>
            </div>
          ) : (
            <>
              <div
                className={`hidden ${GRID} px-5 py-2.5 text-[10px] font-semibold uppercase tracking-widest`}
                style={{ backgroundColor: "#F8F8F6", borderBottom: "1px solid rgba(0,0,0,0.06)", color: "#888" }}
              >
                <span>Name</span>
                <span>Type</span>
                <span>Size</span>
                <span>Date</span>
                <span>Status</span>
                <span className="text-right">Actions</span>
              </div>
              {files.map((doc, i) => (
                <div
                  key={doc.id}
                  className={`flex items-center gap-3 ${GRID} px-4 sm:px-5 py-3`}
                  style={{ borderBottom: i < files.length - 1 ? "1px solid rgba(0,0,0,0.05)" : "none" }}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <FileIcon filename={doc.filename} mimeType={doc.mimeType} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate" style={{ color: "#222" }} title={doc.filename}>{doc.filename}</p>
                      {/* On phones, the other columns fold into this line. */}
                      <p className="text-xs truncate md:hidden" style={{ color: "#999" }}>
                        {doc.type} · {formatDate(doc.date)}
                      </p>
                      <span className="md:hidden mt-1 inline-block">
                        <Badge variant={doc.badge.variant}>{doc.badge.label}</Badge>
                      </span>
                      {doc.note && <p className="text-xs mt-0.5 truncate" style={{ color: "#c0392b" }}>{doc.note}</p>}
                    </div>
                  </div>
                  <span className="hidden md:block text-xs truncate" style={{ color: "#666" }} title={doc.type}>{doc.type}</span>
                  <span className="hidden md:block text-xs" style={{ color: "#888" }}>{formatFileSize(doc.sizeBytes)}</span>
                  <span className="hidden md:block text-xs" style={{ color: "#888" }}>{formatDate(doc.date)}</span>
                  <span className="hidden md:block">
                    <Badge variant={doc.badge.variant}>{doc.badge.label}</Badge>
                  </span>
                  <div className="flex items-center justify-end flex-shrink-0">
                    <a href={`/api/files/${doc.storageKey}`} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold" style={{ color: "#114E3B" }}>
                      View
                    </a>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
