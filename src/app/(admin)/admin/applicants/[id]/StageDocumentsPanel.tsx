"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { MarkdownEditor } from "@/components/shared/MarkdownEditor";
import { renderMarkdown } from "@/lib/markdown";
import {
  AUTO_VARIABLES,
  SUGGESTED_FILL_IN_VARIABLES,
  extractVariables,
  fillTemplate,
  humaniseVariableName,
} from "@/lib/documentTemplates";
import { buildIcs, findDateInText, findZoomLink, interviewStartMs } from "@/lib/ics";
import { InterviewGradeButton, type InterviewGrade } from "./InterviewGradeButton";

interface StageTemplate {
  id: string;
  name: string;
  subject: string;
  bodyMarkdown: string;
}

interface PastSend {
  id: string;
  templateId: string | null;
  subject: string;
  bodyMarkdown: string;
  /** What staff had in the editor (with placeholders) and typed into the fields; null on older sends. */
  editorSubject: string | null;
  editorBody: string | null;
  fieldValues: Record<string, string> | null;
  sentAt: string;
  sentByName: string;
  /** Set when staff cancelled the interview this invite booked. */
  cancelledAt: string | null;
  /** The applicant cancelled from their portal. */
  cancelledByStudent: boolean;
}

interface StageDocumentsPanelProps {
  applicationId: string;
  stageLabel: string;
  studentEmail: string;
  templates: StageTemplate[];
  sends: PastSend[];
  autoValues: Record<string, string>;
  canSend: boolean;
  studentName: string;
  /** The interview grade, if one has been saved. */
  interviewGrade: InterviewGrade | null;
  canGrade: boolean;
}

type InterviewKind = "ONLINE" | "IN_PERSON";

/** Which interview invite a template is, from its name (or a Zoom link in it). */
function interviewKind(t: StageTemplate): InterviewKind | null {
  if (!/interview/i.test(`${t.name} ${t.bodyMarkdown}`)) return null;
  if (/in[\s-]?person|on[\s-]?campus/i.test(t.name)) return "IN_PERSON";
  if (/online|zoom|virtual/i.test(t.name) || /\{\{\s*zoomLink\s*\}\}/.test(t.bodyMarkdown)) return "ONLINE";
  return null;
}

const KIND_LABELS: Record<InterviewKind, string> = { ONLINE: "Online", IN_PERSON: "In person" };

const VARIABLE_GROUPS = [
  { title: "Filled automatically", variables: AUTO_VARIABLES },
  { title: "Fill in below", variables: SUGGESTED_FILL_IN_VARIABLES },
];

/** Friendly labels for fields staff complete before sending. */
const FIELD_LABELS: Record<string, string> = {
  interviewDate: "Interview date",
  interviewTime: "Interview time (New Zealand time)",
  zoomLink: "Zoom link",
};

/** Turns what staff typed or picked into the words the applicant reads. */
function formatFieldValue(key: string, raw: string): string {
  const value = raw.trim();
  if (!value) return "";
  if (key === "interviewDate" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    // Noon avoids any day shift from time zones.
    return new Date(`${value}T12:00:00`).toLocaleDateString("en-NZ", {
      weekday: "long", day: "numeric", month: "long", year: "numeric",
    });
  }
  if (key === "interviewTime") {
    const match = /^(\d{2}):(\d{2})$/.exec(value);
    if (match) {
      const hour = Number(match[1]);
      return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? "am" : "pm"}`;
    }
  }
  return value;
}

function fieldLabel(key: string) {
  return FIELD_LABELS[key] ?? humaniseVariableName(key);
}

function formatSentAt(iso: string) {
  return new Date(iso).toLocaleString("en-NZ", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function StageDocumentsPanel({
  applicationId,
  stageLabel,
  studentEmail,
  templates,
  sends,
  autoValues,
  canSend,
  studentName,
  interviewGrade,
  canGrade,
}: StageDocumentsPanelProps) {
  const router = useRouter();
  const [active, setActive] = useState<StageTemplate | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");
  const [justSent, setJustSent] = useState<string | null>(null);
  const [choosingInterview, setChoosingInterview] = useState(false);
  // Delete needs a second click within a few seconds.
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  /** Opens the review. Sending again starts from exactly what was sent last time. */
  function openReview(t: StageTemplate, lastSend?: PastSend) {
    setActive(t);
    if (lastSend) {
      setSubject(lastSend.editorSubject ?? lastSend.subject);
      setBody(lastSend.editorBody ?? lastSend.bodyMarkdown);
      setFieldValues(lastSend.editorBody ? lastSend.fieldValues ?? {} : {});
    } else {
      setSubject(t.subject);
      setBody(t.bodyMarkdown);
      setFieldValues({});
    }
    setIsEditing(false);
    setError("");
  }

  /** Downloads a calendar event for the interview in this send. */
  function addToCalendar(send: PastSend, startMs: number, link: string | null, cancel = false) {
    const ics = buildIcs({
      uid: `staff-interview-${send.id}@nzcc-admissions`,
      title: `NZCC interview: ${studentName}`,
      startMs,
      method: cancel ? "CANCEL" : "PUBLISH",
      sequence: cancel ? 1 : 0,
      location: link ?? send.fieldValues?.location ?? null,
      url: link,
      description: [`Admissions interview with ${studentName} (${studentEmail}).`, link ? `Zoom: ${link}` : null]
        .filter(Boolean)
        .join("\n\n"),
    });
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${cancel ? "Cancelled interview" : "Interview"} - ${studentName}.ics`.replace(/[\\/:*?"<>|]/g, "");
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  /** Delete (cancel) the interview: first click arms it, the second cancels and emails the applicant. */
  async function deleteInterview(send: PastSend, startMs: number | null, link: string | null) {
    if (confirmDeleteId !== send.id) {
      setConfirmDeleteId(send.id);
      setDeleteError("");
      window.setTimeout(() => setConfirmDeleteId((current) => (current === send.id ? null : current)), 4000);
      return;
    }
    setIsDeleting(true);
    setDeleteError("");
    const res = await fetch(`/api/admin/applicants/${applicationId}/document-sends/${send.id}/cancel`, { method: "POST" });
    setIsDeleting(false);
    setConfirmDeleteId(null);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setDeleteError(data.error ?? "The interview wasn't cancelled. Try again.");
      return;
    }
    // Staff calendar: opening this removes the event added with "Add to calendar".
    if (startMs != null) addToCalendar(send, startMs, link, true);
    router.refresh();
  }

  // Fields staff must complete: custom variables, plus auto ones with no data (e.g. no interview date yet).
  const fields = active ? extractVariables(subject, body).filter((key) => !autoValues[key]) : [];
  // Values as the applicant will read them (dates and times formatted, blanks left out).
  const filled: Record<string, string> = { ...autoValues };
  for (const key of fields) {
    const value = formatFieldValue(key, fieldValues[key] ?? "");
    if (value) filled[key] = value;
  }
  const missing = fields.filter((key) => !filled[key]);
  // Preview shows a readable label where a value is still to come, never {{placeholders}}.
  const previewValues: Record<string, string> = { ...filled };
  for (const key of missing) previewValues[key] = `[${fieldLabel(key)}]`;
  const finalSubject = fillTemplate(subject, filled);
  const finalBody = fillTemplate(body, filled);
  const previewHtml = renderMarkdown(fillTemplate(body, previewValues));

  async function send() {
    if (!active || missing.length > 0) return;
    setIsSending(true);
    setError("");
    const res = await fetch(`/api/admin/applicants/${applicationId}/document-sends`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        templateId: active.id,
        subject: finalSubject,
        bodyMarkdown: finalBody,
        editorSubject: subject,
        editorBody: body,
        fieldValues,
      }),
    });
    setIsSending(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "The email couldn't be sent. Please try again.");
      return;
    }
    setJustSent(active.name);
    setActive(null);
    router.refresh();
  }

  // The online and in-person invites are one "Interview invitation" row; staff pick which when sending.
  const interviewTemplates = templates.filter((t) => interviewKind(t) !== null);
  const otherTemplates = templates.filter((t) => interviewKind(t) === null);

  return (
    <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
      <div className="px-5 py-3.5" style={{ borderBottom: "1px solid rgba(0,0,0,0.06)", backgroundColor: "#F8F8F6" }}>
        <p className="text-[11px] font-semibold uppercase tracking-widest" style={{ color: "#555" }}>
          Documents for {stageLabel}
        </p>
        <p className="text-xs mt-0.5" style={{ color: "#888" }}>
          Nothing is sent automatically. Review each document, then send it to {studentEmail}.
        </p>
      </div>

      {justSent && (
        <p className="px-5 py-2.5 text-sm" style={{ color: "#114E3B", backgroundColor: "rgba(17,78,59,0.06)" }} role="status">
          “{justSent}” was sent.
        </p>
      )}

      {interviewTemplates.length > 0 && (() => {
        const lastSend = sends.find((s) => interviewTemplates.some((t) => t.id === s.templateId));
        const sentTemplate = lastSend ? interviewTemplates.find((t) => t.id === lastSend.templateId) : undefined;
        const sentKind = sentTemplate ? interviewKind(sentTemplate) : null;
        const zoomLink = lastSend && sentKind === "ONLINE" ? lastSend.fieldValues?.zoomLink ?? findZoomLink(lastSend.bodyMarkdown) : null;
        const startMs = lastSend ? interviewStartMs(lastSend.fieldValues, null) : null;
        const isCancelled = !!lastSend?.cancelledAt;
        const booked = lastSend && !isCancelled ? lastSend : null;
        const confirming = !!booked && confirmDeleteId === booked.id;
        return (
          <div
            className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 px-5 py-3.5"
            style={{ borderBottom: otherTemplates.length > 0 ? "1px solid rgba(0,0,0,0.05)" : "none" }}
          >
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold" style={{ color: "#222" }}>
                Interview invitation{sentKind ? ` · ${KIND_LABELS[sentKind]}` : ""}
              </p>
              <p className="text-xs mt-0.5" style={{ color: isCancelled ? "#B91C1C" : lastSend ? "#114E3B" : "#C79A3B" }}>
                {isCancelled
                  ? lastSend!.cancelledByStudent
                    ? `The student cancelled this interview on ${formatSentAt(lastSend!.cancelledAt!)}`
                    : `Cancelled ${formatSentAt(lastSend!.cancelledAt!)} · the applicant was emailed`
                  : lastSend
                    ? `Sent ${formatSentAt(lastSend.sentAt)} by ${lastSend.sentByName}`
                    : "Not sent yet"}
                {!isCancelled && interviewGrade?.score != null ? ` · Graded ${interviewGrade.score}/30` : ""}
              </p>
              {deleteError && <p role="alert" className="text-xs mt-1 text-red-flag">{deleteError}</p>}
            </div>
            <div className="flex items-center gap-2 flex-wrap sm:justify-end">
              {booked && zoomLink && (
                <a
                  href={zoomLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-semibold text-white"
                  style={{ backgroundColor: "#2D8CFF" }}
                  title={zoomLink}
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 10l4.55-2.28A1 1 0 0121 8.62v6.76a1 1 0 01-1.45.9L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                  Join
                </a>
              )}
              {booked && (canGrade || interviewGrade) && (
                <InterviewGradeButton
                  applicationId={applicationId}
                  grade={interviewGrade}
                  defaultFormat={sentKind}
                  defaultDate={booked.fieldValues?.interviewDate ?? findDateInText(booked.bodyMarkdown)}
                  canEdit={canGrade}
                />
              )}
              {booked && canSend && (
                <Button
                  size="sm"
                  variant={confirming ? "danger" : "secondary"}
                  isLoading={isDeleting && confirming}
                  onClick={() => deleteInterview(booked, startMs, zoomLink)}
                  title="Cancels the interview and emails the applicant"
                >
                  {confirming ? "Click again to delete" : "Delete"}
                </Button>
              )}
              {booked && startMs != null && (
                <Button size="sm" variant="secondary" onClick={() => addToCalendar(booked, startMs, zoomLink)}>
                  Add to calendar
                </Button>
              )}
              {canSend && (
                <Button
                  size="sm"
                  variant={lastSend ? "secondary" : "primary"}
                  onClick={() => {
                    if (interviewTemplates.length === 1) openReview(interviewTemplates[0], lastSend);
                    else setChoosingInterview(true);
                  }}
                >
                  {lastSend ? "Review & send again" : "Review & send"}
                </Button>
              )}
            </div>
          </div>
        );
      })()}

      {otherTemplates.map((t, i) => {
        const lastSend = sends.find((s) => s.templateId === t.id);
        return (
          <div
            key={t.id}
            className="flex items-center gap-4 px-5 py-3.5"
            style={{ borderBottom: i < otherTemplates.length - 1 ? "1px solid rgba(0,0,0,0.05)" : "none" }}
          >
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold" style={{ color: "#222" }}>{t.name}</p>
              <p className="text-xs mt-0.5" style={{ color: lastSend ? "#114E3B" : "#C79A3B" }}>
                {lastSend ? `Sent ${formatSentAt(lastSend.sentAt)} by ${lastSend.sentByName}` : "Not sent yet"}
              </p>
            </div>
            {canSend && (
              <Button size="sm" variant={lastSend ? "secondary" : "primary"} onClick={() => openReview(t, lastSend)}>
                {lastSend ? "Review & send again" : "Review & send"}
              </Button>
            )}
          </div>
        );
      })}

      <Modal isOpen={choosingInterview} onClose={() => setChoosingInterview(false)} title="How will the interview be held?" size="sm">
        <div className="grid grid-cols-2 gap-3">
          {(["ONLINE", "IN_PERSON"] as const).map((kind) => {
            const t = interviewTemplates.find((x) => interviewKind(x) === kind);
            if (!t) return null;
            return (
              <button
                key={kind}
                type="button"
                onClick={() => {
                  setChoosingInterview(false);
                  openReview(t, sends.find((s) => s.templateId === t.id));
                }}
                className="flex flex-col items-center gap-2 rounded-xl px-4 py-5 text-sm font-semibold transition-colors hover:bg-black/[0.03]"
                style={{ border: "1.5px solid rgba(0,0,0,0.1)", color: "#114E3B" }}
              >
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
                  {kind === "ONLINE" ? (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 10l4.55-2.28A1 1 0 0121 8.62v6.76a1 1 0 01-1.45.9L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  ) : (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17.66 16.66L13.41 20.9a2 2 0 01-2.83 0l-4.24-4.24a8 8 0 1111.32 0zM15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                  )}
                </svg>
                {KIND_LABELS[kind]}
              </button>
            );
          })}
        </div>
      </Modal>

      <Modal isOpen={!!active} onClose={() => setActive(null)} title={active ? `Review: ${active.name}` : ""} size="xl">
        {active && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-text-muted">
              To <strong className="text-text">{studentEmail}</strong>. Check the details, make any changes for this applicant, then send.
              Changes here don&apos;t affect the template.
            </p>

            {fields.length > 0 && (
              <div className="rounded-lg px-4 py-3" style={{ backgroundColor: "#FFF8ED", border: "1px solid rgba(199,154,59,0.3)" }}>
                <p className="text-sm font-semibold mb-2.5" style={{ color: "#8a6416" }}>Fill in before sending</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {fields.map((key) => {
                    const common = {
                      id: `doc-field-${key}`,
                      label: fieldLabel(key),
                      value: fieldValues[key] ?? "",
                      onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                        setFieldValues((prev) => ({ ...prev, [key]: e.target.value })),
                    };
                    if (key === "interviewDate") {
                      return <Input key={key} {...common} type="date" />;
                    }
                    if (key === "interviewTime") {
                      return <Input key={key} {...common} type="time" step={900} />;
                    }
                    if (key === "zoomLink") {
                      return <Input key={key} {...common} type="url" inputMode="url" placeholder="https://zoom.us/j/…" />;
                    }
                    return <Input key={key} {...common} placeholder={`e.g. ${humaniseVariableName(key).toLowerCase()}`} />;
                  })}
                </div>
              </div>
            )}

            {isEditing ? (
              <>
                <Input id="doc-send-subject" label="Email subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-text">Editing this email only</p>
                  <Button size="sm" variant="ghost" onClick={() => setIsEditing(false)}>Done editing</Button>
                </div>
                <MarkdownEditor
                  value={body}
                  onChange={setBody}
                  variableGroups={VARIABLE_GROUPS}
                  previewValues={previewValues}
                  previewLabel="What the applicant will receive"
                  minHeight={320}
                  allowImages={false}
                />
              </>
            ) : (
              <div className="rounded-lg overflow-hidden" style={{ border: "1px solid rgba(0,0,0,0.08)" }}>
                <div className="flex items-center justify-between gap-3 px-4 py-2.5" style={{ backgroundColor: "#F8F8F6", borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
                  <p className="text-xs truncate" style={{ color: "#555" }}>
                    <span className="font-semibold">Subject:</span> {fillTemplate(subject, previewValues)}
                  </p>
                  <Button size="sm" variant="secondary" onClick={() => setIsEditing(true)}>Edit</Button>
                </div>
                <div
                  className="px-5 py-4 overflow-y-auto"
                  style={{ maxHeight: 420, color: "#222", fontSize: 15, lineHeight: 1.6 }}
                  dangerouslySetInnerHTML={{ __html: previewHtml || '<p style="color:#aaa;">Nothing to preview yet.</p>' }}
                />
              </div>
            )}

            {error && (
              <p className="text-sm px-3 py-2 rounded-lg" style={{ color: "#c0392b", backgroundColor: "rgba(192,57,43,0.06)" }} role="alert">{error}</p>
            )}

            <div className="flex items-center gap-3 justify-end">
              {missing.length > 0 && (
                <p className="text-xs mr-auto" style={{ color: "#8a6416" }}>
                  {missing.length} field{missing.length === 1 ? "" : "s"} still to fill in
                </p>
              )}
              <Button variant="ghost" onClick={() => setActive(null)}>Cancel</Button>
              <Button onClick={send} isLoading={isSending} disabled={missing.length > 0}>
                Send to applicant
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
