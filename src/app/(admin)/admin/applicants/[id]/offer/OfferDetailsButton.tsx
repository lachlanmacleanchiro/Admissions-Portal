"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { Letterhead } from "@/components/shared/Letterhead";
import {
  INTERNATIONAL_BANK_DETAILS,
  OFFER_STATUS_BADGE,
  OFFER_STATUS_LABELS,
  formatNzd,
  offerResponseOptions,
  optionForStatus,
  type OfferFormCategory,
  type OfferStatus,
} from "@/lib/offers";

export interface OfferDetails {
  id: string;
  type: "CONDITIONAL" | "UNCONDITIONAL";
  responseStatus: OfferStatus;
  category: OfferFormCategory;
  academicYear: number;
  depositAmount: number;
  issuedAt: string;
  issuedBy: string;
  acceptanceDeadline: string | null;
  respondedAt: string | null;
  notes: string | null;
  signedName: string | null;
  signedEmail: string | null;
  signatureImage: string | null;
  depositAcknowledged: boolean;
  letterTitle: string | null;
  letterMarkdown: string | null;
  conditions: { id: string; conditionText: string; status: "PENDING" | "SATISFIED" | "WAIVED" }[];
}

interface OfferDetailsButtonProps {
  applicationId: string;
  offer: OfferDetails;
  canManage: boolean;
  /** Deposit status for the application; only shown for the accepted offer. */
  depositStatus: "NOT_PAID" | "PENDING_REVIEW" | "PAID" | null;
}

function fmt(date: string) {
  return new Date(date).toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric" });
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-3 text-sm py-1.5">
      <dt style={{ color: "#888" }}>{label}</dt>
      <dd style={{ color: "#222" }}>{children}</dd>
    </div>
  );
}

export function OfferDetailsButton({ applicationId, offer, canManage, depositStatus }: OfferDetailsButtonProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const chosen = optionForStatus(offer.responseStatus);
  const chosenLabel = offerResponseOptions(offer.category, offer.academicYear).find((o) => o.value === chosen)?.label;

  async function setConditionStatus(conditionId: string, status: "SATISFIED" | "WAIVED") {
    setBusy(conditionId);
    setError("");
    const res = await fetch(`/api/admin/applicants/${applicationId}/offers/${offer.id}/conditions/${conditionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setBusy(null);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "That condition wasn't updated. Try again.");
      return;
    }
    router.refresh();
  }

  async function confirmDeposit() {
    setBusy("deposit");
    setError("");
    const res = await fetch(`/api/admin/applicants/${applicationId}/approve-deposit`, { method: "POST" });
    setBusy(null);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "The deposit wasn't confirmed. Try again.");
      return;
    }
    router.refresh();
  }

  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)} className="text-xs font-semibold" style={{ color: "#114E3B" }}>
        View
      </button>

      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={`${offer.type === "CONDITIONAL" ? "Conditional" : "Unconditional"} offer · ${offer.academicYear}`}
        size="lg"
      >
        <div className="flex flex-col gap-6">
          {offer.responseStatus !== "PENDING" && offer.respondedAt && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg px-4 py-3" style={{ backgroundColor: "#F8F8F6" }}>
              <p className="text-xs" style={{ color: "#666" }}>The offer letter and the student&apos;s signed response, as one PDF.</p>
              <a
                href={`/api/admin/applicants/${applicationId}/offers/${offer.id}/pdf`}
                download
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-semibold text-white"
                style={{ backgroundColor: "#114E3B" }}
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14" />
                </svg>
                Download PDF
              </a>
            </div>
          )}

          <section>
            <dl>
              <Row label="Status">
                <Badge variant={OFFER_STATUS_BADGE[offer.responseStatus]}>{OFFER_STATUS_LABELS[offer.responseStatus]}</Badge>
              </Row>
              <Row label="Form">{offer.category === "DOMESTIC" ? "Domestic (card payment)" : "International (wire transfer)"}</Row>
              <Row label="Sent">{fmt(offer.issuedAt)} by {offer.issuedBy}</Row>
              {offer.acceptanceDeadline && <Row label="Respond by">{fmt(offer.acceptanceDeadline)}</Row>}
              <Row label="Deposit">{formatNzd(offer.depositAmount)}</Row>
            </dl>
          </section>

          {(offer.conditions.length > 0 || offer.notes) && (
            <section>
              <h3 className="text-[11px] font-semibold uppercase tracking-widest mb-2" style={{ color: "#999" }}>
                {offer.type === "CONDITIONAL" ? "Conditions" : "Notes to student"}
              </h3>
              {offer.notes && (
                <p className="text-sm whitespace-pre-line rounded-lg px-3 py-2 mb-2" style={{ backgroundColor: "#F8F8F6", color: "#444" }}>{offer.notes}</p>
              )}
              <ul className="flex flex-col gap-2">
                {offer.conditions.map((c) => (
                  <li key={c.id} className="flex items-start justify-between gap-3 text-sm">
                    <span style={{ color: "#333" }}>{c.conditionText}</span>
                    {canManage && c.status === "PENDING" ? (
                      <span className="flex gap-3 flex-shrink-0">
                        <button type="button" disabled={busy === c.id} onClick={() => setConditionStatus(c.id, "SATISFIED")} className="text-xs font-semibold" style={{ color: "#114E3B" }}>
                          Mark met
                        </button>
                        <button type="button" disabled={busy === c.id} onClick={() => setConditionStatus(c.id, "WAIVED")} className="text-xs font-semibold" style={{ color: "#888" }}>
                          Waive
                        </button>
                      </span>
                    ) : (
                      <Badge variant={c.status === "SATISFIED" ? "green" : c.status === "WAIVED" ? "muted" : "gold"} className="flex-shrink-0">
                        {c.status === "SATISFIED" ? "Met" : c.status === "WAIVED" ? "Waived" : "Pending"}
                      </Badge>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-widest mb-2" style={{ color: "#999" }}>Offer letter sent to the student</h3>
            {offer.letterMarkdown ? (
              <div className="rounded-lg p-2 sm:p-3" style={{ backgroundColor: "#F3F3F0" }}>
                <Letterhead markdown={offer.letterMarkdown} title={offer.letterTitle} />
              </div>
            ) : (
              <p className="text-sm" style={{ color: "#888" }}>
                This offer was sent before offer letters were saved with offers, so there&apos;s no letter on record. The PDF uses the current offer letter template.
              </p>
            )}
          </section>

          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-widest mb-2" style={{ color: "#999" }}>Student's response</h3>
            {offer.responseStatus === "PENDING" ? (
              <p className="text-sm" style={{ color: "#888" }}>The student hasn't responded yet.</p>
            ) : !offer.signedName ? (
              <p className="text-sm" style={{ color: "#888" }}>No signed response on record for this offer.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {chosenLabel && (
                  <p className="text-sm rounded-lg px-3 py-2" style={{ backgroundColor: "#EEF5F1", color: "#114E3B" }}>{chosenLabel}</p>
                )}
                <dl>
                  <Row label="Full name">{offer.signedName}</Row>
                  <Row label="Email">{offer.signedEmail}</Row>
                  {offer.respondedAt && <Row label="Date of signing">{fmt(offer.respondedAt)}</Row>}
                  {offer.responseStatus === "ACCEPTED" && (
                    <Row label="Part B">
                      {offer.depositAcknowledged
                        ? `Student confirmed they paid ${formatNzd(offer.depositAmount)} by ${offer.category === "DOMESTIC" ? "card" : "wire transfer"}.`
                        : "Not confirmed"}
                    </Row>
                  )}
                </dl>
                {offer.signatureImage && (
                  <div className="rounded-lg p-2" style={{ border: "1px solid rgba(0,0,0,0.1)" }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={offer.signatureImage} alt={`Signature of ${offer.signedName}`} className="w-full max-h-36 object-contain" />
                  </div>
                )}
              </div>
            )}
          </section>

          {offer.responseStatus === "ACCEPTED" && depositStatus && (
            <section className="rounded-lg px-4 py-3" style={{ backgroundColor: depositStatus === "PAID" ? "#EEF5F1" : "#FFF8ED" }}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold" style={{ color: "#222" }}>Enrolment deposit</p>
                  <p className="text-xs mt-0.5" style={{ color: "#666" }}>
                    {depositStatus === "PAID"
                      ? "Received and confirmed."
                      : offer.category === "DOMESTIC"
                        ? "Check the card payment has come through, then confirm it."
                        : `Check the wire transfer has arrived in the ${INTERNATIONAL_BANK_DETAILS[0].value} account (reference: student's name), then confirm it.`}
                  </p>
                </div>
                {depositStatus === "PAID" ? (
                  <Badge variant="green">Received</Badge>
                ) : canManage && depositStatus === "PENDING_REVIEW" ? (
                  <Button size="sm" onClick={confirmDeposit} isLoading={busy === "deposit"}>
                    Confirm deposit received
                  </Button>
                ) : (
                  <Badge variant="gold">Awaiting payment</Badge>
                )}
              </div>
            </section>
          )}

          {error && <p role="alert" className="text-sm text-red-flag">{error}</p>}
        </div>
      </Modal>
    </>
  );
}
