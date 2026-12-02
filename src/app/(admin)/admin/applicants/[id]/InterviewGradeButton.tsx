"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";

export interface InterviewGrade {
  score: number | null;
  notes: string | null;
  interviewDate: string | null;
  format: "ONLINE" | "IN_PERSON" | null;
}

interface InterviewGradeButtonProps {
  applicationId: string;
  grade: InterviewGrade | null;
  /** From the invite that was sent; used until a grade is saved. */
  defaultFormat: "ONLINE" | "IN_PERSON" | null;
  defaultDate: string | null;
  canEdit: boolean;
}

/** "Grade": record how the interview went. Results show in the Consideration Summary. */
export function InterviewGradeButton({ applicationId, grade, defaultFormat, defaultDate, canEdit }: InterviewGradeButtonProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [score, setScore] = useState("");
  const [format, setFormat] = useState<"" | "ONLINE" | "IN_PERSON">("");
  const [interviewDate, setInterviewDate] = useState("");
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  function open() {
    setScore(grade?.score?.toString() ?? "");
    setFormat(grade?.format ?? defaultFormat ?? "");
    setInterviewDate(grade?.interviewDate?.slice(0, 10) ?? defaultDate ?? "");
    setNotes(grade?.notes ?? "");
    setError("");
    setIsOpen(true);
  }

  async function save() {
    const value = score.trim() ? Number(score) : null;
    if (value != null && (!Number.isInteger(value) || value < 1 || value > 30)) {
      setError("Enter a score from 1 to 30.");
      return;
    }
    setIsSaving(true);
    setError("");
    const res = await fetch(`/api/admin/applicants/${applicationId}/interview-review`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ score: value, notes: notes.trim() || null, interviewDate: interviewDate || null, format: format || null }),
    });
    setIsSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "The grade wasn't saved. Try again.");
      return;
    }
    setIsOpen(false);
    router.refresh();
  }

  const graded = grade?.score != null;

  return (
    <>
      <Button size="sm" variant={graded ? "secondary" : "primary"} onClick={open}>
        {graded ? `Grade · ${grade!.score}/30` : "Grade"}
      </Button>

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Grade interview" size="md">
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="grade-score" className="text-sm font-semibold text-text mb-1.5 block">Score (out of 30)</label>
              <input
                id="grade-score"
                type="number"
                inputMode="numeric"
                min={1}
                max={30}
                value={score}
                onChange={(e) => setScore(e.target.value)}
                disabled={!canEdit}
                className="w-full px-4 py-2.5 text-sm rounded-lg"
                style={{ backgroundColor: "#F8F8F6", border: "1.5px solid rgba(0,0,0,0.1)" }}
              />
            </div>
            <Select label="Format" value={format} onChange={(e) => setFormat(e.target.value as "" | "ONLINE" | "IN_PERSON")} disabled={!canEdit}>
              <option value="">Not set</option>
              <option value="ONLINE">Online</option>
              <option value="IN_PERSON">In person</option>
            </Select>
          </div>
          <div>
            <label htmlFor="grade-date" className="text-sm font-semibold text-text mb-1.5 block">Interview date</label>
            <input
              id="grade-date"
              type="date"
              value={interviewDate}
              onChange={(e) => setInterviewDate(e.target.value)}
              disabled={!canEdit}
              className="w-full px-4 py-2.5 text-sm rounded-lg"
              style={{ backgroundColor: "#F8F8F6", border: "1.5px solid rgba(0,0,0,0.1)" }}
            />
          </div>
          <Textarea label="Notes" rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!canEdit} />
          <p className="text-xs" style={{ color: "#888" }}>The grade appears in the Consideration Summary under Interview.</p>
          {error && <p role="alert" className="text-sm text-red-flag">{error}</p>}
          <div className="flex gap-3 justify-end">
            <Button variant="ghost" onClick={() => setIsOpen(false)}>{canEdit ? "Cancel" : "Close"}</Button>
            {canEdit && <Button onClick={save} isLoading={isSaving}>Save grade</Button>}
          </div>
        </div>
      </Modal>
    </>
  );
}
