"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { SignaturePad } from "@/components/shared/SignaturePad";
import {
  INTERNATIONAL_BANK_DETAILS,
  formatNzd,
  offerResponseOptions,
  type OfferFormCategory,
  type OfferResponseOption,
} from "@/lib/offers";

interface OfferResponseFormProps {
  offerId: string;
  category: OfferFormCategory;
  academicYear: number;
  depositAmount: number;
  paymentLink: string | null;
  defaultName: string;
  defaultEmail: string;
}

type Errors = Partial<Record<"option" | "signedName" | "signedEmail" | "deposit" | "signature", string>>;

const inputClass = "w-full px-3 py-3 text-base sm:text-sm rounded-lg bg-white";
const inputStyle = { border: "1.5px solid rgba(0,0,0,0.12)" };

function todayLabel() {
  return new Date().toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric" });
}

export function OfferResponseForm({
  offerId,
  category,
  academicYear,
  depositAmount,
  paymentLink,
  defaultName,
  defaultEmail,
}: OfferResponseFormProps) {
  const router = useRouter();
  const options = offerResponseOptions(category, academicYear);
  const [step, setStep] = useState<"form" | "review">("form");
  const [option, setOption] = useState<OfferResponseOption | null>(null);
  const [signedName, setSignedName] = useState(defaultName);
  const [signedEmail, setSignedEmail] = useState(defaultEmail);
  const [depositAcknowledged, setDepositAcknowledged] = useState(false);
  const [signature, setSignature] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const accepting = option === "ACCEPT";
  const amount = formatNzd(depositAmount);

  function validate(): Errors {
    const next: Errors = {};
    if (!signedName.trim()) next.signedName = "Enter your full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(signedEmail.trim())) next.signedEmail = "Enter a valid email address.";
    if (!option) next.option = "Choose how you'd like to respond.";
    if (accepting && !depositAcknowledged) next.deposit = "Confirm you've paid your deposit.";
    if (!signature) next.signature = "Sign the form to continue.";
    return next;
  }

  function handleReview(e: React.FormEvent) {
    e.preventDefault();
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) {
      const first = Object.keys(next)[0];
      document.getElementById(`field-${first}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSubmitError("");
    setStep("review");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleConfirm() {
    setIsSubmitting(true);
    setSubmitError("");
    const res = await fetch(`/api/student/offers/${offerId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        option,
        signedName: signedName.trim(),
        signedEmail: signedEmail.trim(),
        depositAcknowledged: accepting && depositAcknowledged,
        signature,
      }),
    });
    setIsSubmitting(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setSubmitError(data.error ?? "Your response wasn't sent. Check your connection and try again.");
      return;
    }
    router.refresh();
  }

  if (step === "review") {
    const chosen = options.find((o) => o.value === option);
    return (
      <section aria-labelledby="review-heading" className="px-4 sm:px-8 py-6">
        <h2 id="review-heading" className="font-serif text-xl text-text mb-1">Check your response</h2>
        <p className="text-sm text-text-muted mb-5">Once you confirm, your response is final and is sent to the admissions team.</p>

        <dl className="flex flex-col gap-4 text-sm">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-widest mb-1" style={{ color: "#888" }}>Your response</dt>
            <dd className="rounded-lg px-4 py-3" style={{ backgroundColor: "#EEF5F1", color: "#114E3B" }}>{chosen?.label}</dd>
          </div>
          {accepting && (
            <div>
              <dt className="text-xs font-semibold uppercase tracking-widest mb-1" style={{ color: "#888" }}>Enrolment deposit</dt>
              <dd style={{ color: "#333" }}>
                {category === "DOMESTIC"
                  ? `I have paid my ${amount} deposit by card.`
                  : `I have paid my ${amount} deposit by wire transfer.`}
              </dd>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-widest mb-1" style={{ color: "#888" }}>Full name</dt>
              <dd className="break-words" style={{ color: "#333" }}>{signedName.trim()}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-widest mb-1" style={{ color: "#888" }}>Email</dt>
              <dd className="break-all" style={{ color: "#333" }}>{signedEmail.trim()}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-widest mb-1" style={{ color: "#888" }}>Date of signing</dt>
              <dd style={{ color: "#333" }}>{todayLabel()}</dd>
            </div>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-widest mb-1" style={{ color: "#888" }}>Signature</dt>
            <dd className="rounded-lg bg-white p-2" style={{ border: "1px solid rgba(0,0,0,0.1)" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {signature && <img src={signature} alt={`Signature of ${signedName.trim()}`} className="w-full max-h-40 object-contain" />}
            </dd>
          </div>
        </dl>

        {submitError && <p role="alert" className="text-sm text-red-flag mt-4">{submitError}</p>}

        <div className="flex flex-col-reverse sm:flex-row gap-3 sm:justify-end mt-6">
          <Button variant="secondary" size="lg" onClick={() => setStep("form")} disabled={isSubmitting}>
            Go back and edit
          </Button>
          <Button size="lg" onClick={handleConfirm} isLoading={isSubmitting}>
            Confirm and submit
          </Button>
        </div>
      </section>
    );
  }

  return (
    <form onSubmit={handleReview} noValidate className="px-4 sm:px-8 py-6 flex flex-col gap-6">
      <p className="text-xs" style={{ color: "#888" }}>
        <span className="text-red-flag">*</span> Required
      </p>

      <h2 className="text-base font-bold underline underline-offset-4" style={{ color: "#114E3B" }}>
        Part A – Your response to the Enrolment Offer
      </h2>

      <div id="field-signedName">
        <label htmlFor="signedName" className="block text-sm font-medium text-text mb-1.5">
          Full name for digital signature <span className="text-red-flag">*</span>
        </label>
        <input
          id="signedName"
          value={signedName}
          onChange={(e) => setSignedName(e.target.value)}
          autoComplete="name"
          aria-invalid={!!errors.signedName}
          aria-describedby={errors.signedName ? "signedName-error" : undefined}
          className={inputClass}
          style={inputStyle}
        />
        {errors.signedName && <p id="signedName-error" className="text-xs text-red-flag mt-1">{errors.signedName}</p>}
      </div>

      <div>
        <p className="block text-sm font-medium text-text mb-1.5">Date of signing</p>
        <p className="px-3 py-3 text-base sm:text-sm rounded-lg" style={{ backgroundColor: "rgba(0,0,0,0.03)", color: "#444" }}>{todayLabel()}</p>
      </div>

      <div id="field-signedEmail">
        <label htmlFor="signedEmail" className="block text-sm font-medium text-text mb-1.5">
          Email address <span className="text-red-flag">*</span>
        </label>
        <input
          id="signedEmail"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={signedEmail}
          onChange={(e) => setSignedEmail(e.target.value)}
          aria-invalid={!!errors.signedEmail}
          aria-describedby={errors.signedEmail ? "signedEmail-error" : undefined}
          className={inputClass}
          style={inputStyle}
        />
        {errors.signedEmail && <p id="signedEmail-error" className="text-xs text-red-flag mt-1">{errors.signedEmail}</p>}
      </div>

      <fieldset id="field-option" aria-describedby={errors.option ? "option-error" : undefined}>
        <legend className="text-sm font-medium text-text mb-2">
          Your response to the enrolment offer <span className="text-red-flag">*</span>
        </legend>
        <div className="flex flex-col gap-2">
          {options.map((o) => {
            const checked = option === o.value;
            return (
              <label
                key={o.value}
                className="flex items-start gap-3 px-4 py-3.5 rounded-xl cursor-pointer transition-colors"
                style={{
                  backgroundColor: checked ? "#EEF5F1" : "#fff",
                  border: `1.5px solid ${checked ? "#114E3B" : "rgba(0,0,0,0.1)"}`,
                }}
              >
                <input
                  type="radio"
                  name="option"
                  value={o.value}
                  checked={checked}
                  onChange={() => setOption(o.value)}
                  className="mt-0.5 w-5 h-5 flex-shrink-0 accent-[#114E3B]"
                />
                <span className="text-sm leading-relaxed" style={{ color: "#333" }}>{o.label}</span>
              </label>
            );
          })}
        </div>
        {errors.option && <p id="option-error" className="text-xs text-red-flag mt-1">{errors.option}</p>}
      </fieldset>

      {accepting && (
        <section aria-labelledby="part-b-heading" className="flex flex-col gap-4">
          <h2 id="part-b-heading" className="text-base font-bold underline underline-offset-4" style={{ color: "#222" }}>
            Part B – Enrolment Deposit
          </h2>

          {category === "DOMESTIC" ? (
            <>
              <p className="text-sm leading-relaxed" style={{ color: "#333" }}>
                To confirm your acceptance, please pay your <strong>{amount}</strong> deposit by card using the link below.{" "}
                <strong>Note:</strong> once payment is completed, please return to this form and press <strong>Submit</strong>.
              </p>
              {paymentLink && (
                <a
                  href={paymentLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 self-start px-5 py-3 rounded-lg text-sm font-semibold"
                  style={{ backgroundColor: "#C79A3B", color: "#fff" }}
                >
                  Pay deposit by card
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5" />
                  </svg>
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              )}
              {!paymentLink && (
                <p className="text-sm rounded-lg px-4 py-3" style={{ backgroundColor: "#FFF8ED", color: "#8a6416" }}>
                  The card payment link isn&apos;t available right now. Please message the admissions team and they&apos;ll send it to you.
                </p>
              )}
            </>
          ) : (
            <>
              <p className="text-sm leading-relaxed" style={{ color: "#333" }}>
                Please pay your <strong>{amount}</strong> deposit by international wire transfer to the account below.{" "}
                <strong>Use your first and last name as the payment reference.</strong>
              </p>
              <dl className="rounded-xl p-4 grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-x-6 gap-y-1 sm:gap-y-2 text-sm" style={{ backgroundColor: "#F8F8F6", border: "1px solid rgba(0,0,0,0.06)" }}>
                {INTERNATIONAL_BANK_DETAILS.map((d) => (
                  <div key={d.label} className="contents">
                    <dt className="text-xs sm:text-sm mt-2 sm:mt-0" style={{ color: "#888" }}>{d.label}</dt>
                    <dd className="font-medium break-words" style={{ color: "#222" }}>{d.value}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}

          <div id="field-deposit">
            <label className="flex items-start gap-3 text-sm cursor-pointer" style={{ color: "#333" }}>
              <input
                type="checkbox"
                checked={depositAcknowledged}
                onChange={(e) => setDepositAcknowledged(e.target.checked)}
                aria-invalid={!!errors.deposit}
                className="mt-0.5 w-5 h-5 flex-shrink-0 accent-[#114E3B]"
              />
              <span>
                {category === "DOMESTIC"
                  ? `I have paid my ${amount} deposit using the card payment link.`
                  : `I have paid my ${amount} deposit by wire transfer, using my first and last name as the reference.`}{" "}
                <span className="text-red-flag">*</span>
              </span>
            </label>
            {errors.deposit && <p className="text-xs text-red-flag mt-1">{errors.deposit}</p>}
          </div>
        </section>
      )}

      <div id="field-signature">
        <p className="block text-sm font-medium text-text mb-1.5">
          Signature <span className="text-red-flag">*</span>
        </p>
        <SignaturePad onChange={setSignature} invalid={!!errors.signature} />
        {errors.signature && <p className="text-xs text-red-flag">{errors.signature}</p>}
      </div>

      <div>
        <Button type="submit" size="lg" className="w-full sm:w-auto">
          Submit
        </Button>
        <p className="text-xs mt-2" style={{ color: "#888" }}>You'll be able to check your answers before they're sent.</p>
      </div>
    </form>
  );
}
