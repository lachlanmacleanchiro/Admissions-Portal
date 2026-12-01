"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { DEFAULT_DEPOSIT_AMOUNT, offerResponseOptions, type OfferFormCategory } from "@/lib/offers";

const STANDARD_CONDITIONS = [
  "Successful completion of NCEA Level 3 (or equivalent) with required credits",
  "Certified copies of academic transcripts provided",
  "Satisfactory police vetting check",
];

const fieldClass = "w-full px-3 py-2.5 text-sm rounded-lg";
const fieldStyle = { backgroundColor: "#F8F8F6", border: "1.5px solid rgba(0,0,0,0.1)" };

interface NewOfferButtonProps {
  applicationId: string;
  category: OfferFormCategory;
  defaultAcademicYear: number;
  /** Card payment link from the most recent domestic offer, to save retyping it. */
  lastPaymentLink: string | null;
  hasPendingOffer: boolean;
}

export function NewOfferButton({ applicationId, category, defaultAcademicYear, lastPaymentLink, hasPendingOffer }: NewOfferButtonProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [type, setType] = useState<"CONDITIONAL" | "UNCONDITIONAL">("UNCONDITIONAL");
  const [academicYear, setAcademicYear] = useState(String(defaultAcademicYear));
  const [depositAmount, setDepositAmount] = useState(String(DEFAULT_DEPOSIT_AMOUNT[category]));
  const [paymentLink, setPaymentLink] = useState(lastPaymentLink ?? "");
  const [deadline, setDeadline] = useState("");
  const [notifyStudent, setNotifyStudent] = useState(true);
  const [selectedStandard, setSelectedStandard] = useState<Set<string>>(new Set());
  const [customConditions, setCustomConditions] = useState<string[]>([""]);
  const [conditionNotes, setConditionNotes] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const isDomestic = category === "DOMESTIC";
  const yearNumber = Number(academicYear);
  const previewYear = Number.isInteger(yearNumber) && yearNumber > 2000 ? yearNumber : defaultAcademicYear;

  function toggleStandard(text: string) {
    setSelectedStandard((prev) => {
      const next = new Set(prev);
      if (next.has(text)) next.delete(text);
      else next.add(text);
      return next;
    });
  }

  async function handleSend() {
    setError("");
    const conditions = [
      ...Array.from(selectedStandard).map((conditionText) => ({ conditionText, isStandard: true })),
      ...customConditions.filter((c) => c.trim()).map((conditionText) => ({ conditionText: conditionText.trim(), isStandard: false })),
    ];
    if (type === "CONDITIONAL" && conditions.length === 0 && !conditionNotes.trim()) {
      setError("Add at least one condition, or describe the conditions in the notes.");
      return;
    }
    if (isDomestic && !paymentLink.trim().startsWith("https://")) {
      setError("Add the card payment link (starting with https://) so the student can pay their deposit.");
      return;
    }

    setIsLoading(true);
    const res = await fetch(`/api/admin/applicants/${applicationId}/offers`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type,
        academicYear,
        depositAmount,
        paymentLink: isDomestic ? paymentLink.trim() : null,
        acceptanceDeadline: deadline || null,
        conditions,
        notes: type === "CONDITIONAL" ? conditionNotes.trim() || null : null,
        notifyStudent,
      }),
    });
    setIsLoading(false);

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "The offer wasn't sent. Try again.");
      return;
    }

    setIsOpen(false);
    setSelectedStandard(new Set());
    setCustomConditions([""]);
    setConditionNotes("");
    setDeadline("");
    router.refresh();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label="Send new offer"
        title="Send new offer"
        className="w-9 h-9 flex items-center justify-center rounded-full shadow-sm transition-opacity hover:opacity-90"
        style={{ backgroundColor: "#114E3B", color: "#fff" }}
      >
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
          <path strokeLinecap="round" d="M12 5v14M5 12h14" />
        </svg>
      </button>

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Send new offer" size="lg">
        <div className="flex flex-col gap-5">
          <div className="rounded-lg px-4 py-3 text-sm" style={{ backgroundColor: "#EEF5F1", color: "#114E3B" }}>
            <p className="font-semibold">{isDomestic ? "Domestic" : "International"} response form</p>
            <p className="text-xs mt-0.5" style={{ color: "#2f6b55" }}>
              {isDomestic
                ? "The student chooses from 4 options, signs, and pays their deposit by card using the link below."
                : "The student chooses from 3 options, signs, and pays their deposit by wire transfer to the College's ASB account."}
            </p>
          </div>

          {hasPendingOffer && (
            <p className="rounded-lg px-4 py-3 text-xs" style={{ backgroundColor: "#FFF8ED", border: "1px solid rgba(199,154,59,0.3)", color: "#8a6416" }}>
              This student already has an offer awaiting a response. Sending a new one marks that offer as expired.
            </p>
          )}

          <div role="group" aria-label="Offer type" className="flex gap-3">
            {(["UNCONDITIONAL", "CONDITIONAL"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                aria-pressed={type === t}
                className="flex-1 px-4 py-2.5 text-sm font-semibold rounded-lg"
                style={{ backgroundColor: type === t ? "#114E3B" : "#F8F8F6", color: type === t ? "#fff" : "#555" }}
              >
                {t === "CONDITIONAL" ? "Conditional" : "Unconditional"}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="offer-year" className="block text-sm font-medium text-text mb-1.5">Academic year</label>
              <input id="offer-year" type="number" inputMode="numeric" value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} className={fieldClass} style={fieldStyle} />
            </div>
            <div>
              <label htmlFor="offer-deposit" className="block text-sm font-medium text-text mb-1.5">Deposit (NZD)</label>
              <input id="offer-deposit" type="number" inputMode="numeric" min={0} value={depositAmount} onChange={(e) => setDepositAmount(e.target.value)} className={fieldClass} style={fieldStyle} />
            </div>
            <div>
              <label htmlFor="offer-deadline" className="block text-sm font-medium text-text mb-1.5">
                Respond by <span className="font-normal" style={{ color: "#999" }}>(optional)</span>
              </label>
              <input id="offer-deadline" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className={fieldClass} style={fieldStyle} />
            </div>
          </div>

          {isDomestic && (
            <div>
              <label htmlFor="offer-link" className="block text-sm font-medium text-text mb-1.5">Card payment link</label>
              <input
                id="offer-link"
                type="url"
                inputMode="url"
                placeholder="https://"
                value={paymentLink}
                onChange={(e) => setPaymentLink(e.target.value)}
                className={fieldClass}
                style={fieldStyle}
              />
              <p className="text-xs mt-1" style={{ color: "#999" }}>Shown in Part B when the student accepts.</p>
            </div>
          )}

          {type === "CONDITIONAL" && (
            <>
              <fieldset>
                <legend className="block text-sm font-medium text-text mb-1.5">Standard conditions</legend>
                <div className="flex flex-col gap-1.5">
                  {STANDARD_CONDITIONS.map((c) => (
                    <label key={c} className="flex items-start gap-2 text-sm" style={{ color: "#333" }}>
                      <input type="checkbox" className="mt-0.5" checked={selectedStandard.has(c)} onChange={() => toggleStandard(c)} />
                      {c}
                    </label>
                  ))}
                </div>
              </fieldset>

              <div>
                <p className="block text-sm font-medium text-text mb-1.5">Custom conditions</p>
                {customConditions.map((val, i) => (
                  <input
                    key={i}
                    aria-label={`Custom condition ${i + 1}`}
                    value={val}
                    onChange={(e) => {
                      const next = [...customConditions];
                      next[i] = e.target.value;
                      setCustomConditions(next);
                    }}
                    placeholder="Enter condition text…"
                    className={`${fieldClass} mb-2`}
                    style={fieldStyle}
                  />
                ))}
                <button type="button" onClick={() => setCustomConditions([...customConditions, ""])} className="text-xs font-semibold" style={{ color: "#114E3B" }}>
                  + Add another condition
                </button>
              </div>

              <div>
                <label htmlFor="offer-condition-notes" className="block text-sm font-medium text-text mb-1.5">Notes on the conditions</label>
                <textarea
                  id="offer-condition-notes"
                  rows={4}
                  value={conditionNotes}
                  onChange={(e) => setConditionNotes(e.target.value)}
                  placeholder="e.g. Please upload your final NCEA results by 15 January. Your place is confirmed once we've verified them."
                  className={fieldClass}
                  style={fieldStyle}
                />
                <p className="text-xs mt-1" style={{ color: "#999" }}>The student sees these notes with their offer.</p>
              </div>
            </>
          )}

          <details className="rounded-lg px-4 py-3" style={{ backgroundColor: "#F8F8F6" }}>
            <summary className="text-sm font-medium cursor-pointer" style={{ color: "#333" }}>Preview the student's options</summary>
            <ol className="mt-3 flex flex-col gap-2 list-decimal pl-5 text-xs" style={{ color: "#555" }}>
              {offerResponseOptions(category, previewYear).map((o) => (
                <li key={o.value}>{o.label}</li>
              ))}
            </ol>
          </details>

          <label className="flex items-center gap-2 text-sm" style={{ color: "#333" }}>
            <input type="checkbox" checked={notifyStudent} onChange={(e) => setNotifyStudent(e.target.checked)} />
            Email the student that they have an offer
          </label>

          {error && <p role="alert" className="text-sm text-red-flag">{error}</p>}

          <div className="flex gap-3 justify-end">
            <Button variant="ghost" onClick={() => setIsOpen(false)}>Cancel</Button>
            <Button onClick={handleSend} isLoading={isLoading}>Send offer</Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
