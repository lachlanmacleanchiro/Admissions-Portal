"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { DEFAULT_DEPOSIT_AMOUNT, type OfferFormCategory } from "@/lib/offers";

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
  /** Whether the deposit card payment link is set in Settings → General. */
  paymentLinkConfigured: boolean;
  hasPendingOffer: boolean;
}

export function NewOfferButton({ applicationId, category, defaultAcademicYear, paymentLinkConfigured, hasPendingOffer }: NewOfferButtonProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [type, setType] = useState<"CONDITIONAL" | "UNCONDITIONAL">("UNCONDITIONAL");
  const [academicYear, setAcademicYear] = useState(String(defaultAcademicYear));
  const [depositAmount, setDepositAmount] = useState(String(DEFAULT_DEPOSIT_AMOUNT[category]));
  const [deadline, setDeadline] = useState("");
  const [notifyStudent, setNotifyStudent] = useState(true);
  const [selectedStandard, setSelectedStandard] = useState<Set<string>>(new Set());
  // Custom conditions staff have confirmed, plus the one being typed.
  const [customConditions, setCustomConditions] = useState<string[]>([]);
  const [customDraft, setCustomDraft] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const isDomestic = category === "DOMESTIC";

  function toggleStandard(text: string) {
    setSelectedStandard((prev) => {
      const next = new Set(prev);
      if (next.has(text)) next.delete(text);
      else next.add(text);
      return next;
    });
  }

  function addCustomCondition() {
    const text = customDraft.trim().replace(/\s+/g, " ");
    if (!text) return;
    if (!customConditions.includes(text)) setCustomConditions([...customConditions, text]);
    setCustomDraft("");
  }

  async function handleSend() {
    setError("");
    if (type === "CONDITIONAL" && customDraft.trim()) {
      setError("Press Add to include the custom condition you typed, or clear it.");
      return;
    }
    const conditions = [
      ...Array.from(selectedStandard).map((conditionText) => ({ conditionText, isStandard: true })),
      ...customConditions.map((conditionText) => ({ conditionText, isStandard: false })),
    ];
    if (type === "CONDITIONAL" && conditions.length === 0) {
      setError("Add at least one condition for a conditional offer.");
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
        acceptanceDeadline: deadline || null,
        conditions,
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
    setCustomConditions([]);
    setCustomDraft("");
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

          {isDomestic && !paymentLinkConfigured && (
            <p role="alert" className="rounded-lg px-4 py-3 text-xs" style={{ backgroundColor: "#FDECEA", color: "#a93226" }}>
              No deposit card payment link is set. Add one in{" "}
              <Link href="/admin/settings" className="font-semibold underline">Settings → General</Link> before sending a domestic offer.
            </p>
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
                <label htmlFor="offer-custom-condition" className="block text-sm font-medium text-text mb-1.5">Custom conditions</label>
                {customConditions.length > 0 && (
                  <ul className="flex flex-col gap-2 mb-2">
                    {customConditions.map((c) => (
                      <li key={c} className="flex items-start gap-2 rounded-lg pl-3 pr-1 py-1.5 text-sm" style={{ backgroundColor: "#EEF5F1", color: "#114E3B" }}>
                        <span className="flex-1 py-1 break-words">{c}</span>
                        <button
                          type="button"
                          onClick={() => setCustomConditions(customConditions.filter((x) => x !== c))}
                          aria-label={`Remove condition: ${c}`}
                          title="Remove"
                          className="flex-shrink-0 w-7 h-7 rounded-md flex items-center justify-center hover:bg-black/[0.06] transition-colors"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
                            <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
                          </svg>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex gap-2">
                  <input
                    id="offer-custom-condition"
                    value={customDraft}
                    onChange={(e) => setCustomDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addCustomCondition();
                      }
                    }}
                    placeholder="e.g. Upload a copy of your student visa"
                    className={fieldClass}
                    style={fieldStyle}
                  />
                  <Button type="button" variant="secondary" onClick={addCustomCondition} disabled={!customDraft.trim()}>
                    Add
                  </Button>
                </div>
                <p className="text-xs mt-1" style={{ color: "#999" }}>The student sees each condition with their offer and can upload evidence for it.</p>
              </div>
            </>
          )}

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
