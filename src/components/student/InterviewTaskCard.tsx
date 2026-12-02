"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

export const ADMISSIONS_EMAIL = "admissions.assist@nzchiro.co.nz";

interface InterviewTaskCardProps {
  sendId: string;
  when: string;
  zoomLink: string | null;
  location: string | null;
}

type Step = "choose" | "reschedule" | "rescheduled" | "cancel";

/** The applicant's booked interview, shown as a task: Join, or "Can't make it?" to reschedule or cancel. */
export function InterviewTaskCard({ sendId, when, zoomLink, location }: InterviewTaskCardProps) {
  const router = useRouter();
  const [step, setStep] = useState<Step | null>(null);
  const [message, setMessage] = useState("");
  const [preferredTime, setPreferredTime] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");

  function open() {
    setMessage(`Kia ora,\n\nI would like to reschedule my interview on ${when}, as I can't make it anymore.`);
    setPreferredTime("");
    setError("");
    setStep("choose");
  }

  async function sendReschedule() {
    if (!preferredTime.trim()) {
      setError("Let us know when you'd like the interview to take place.");
      return;
    }
    setIsBusy(true);
    setError("");
    const res = await fetch("/api/student/mail-threads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject: "Request to reschedule my interview",
        body: `${message.trim()}\n\nWhen I'd like the interview to take place: ${preferredTime.trim()}`,
      }),
    }).catch(() => null);
    setIsBusy(false);
    if (!res?.ok) {
      setError("Your message wasn't sent. Check your connection and try again.");
      return;
    }
    setStep("rescheduled");
  }

  async function confirmCancel() {
    setIsBusy(true);
    setError("");
    const res = await fetch("/api/student/interview/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sendId }),
    }).catch(() => null);
    setIsBusy(false);
    if (!res?.ok) {
      const data = res ? await res.json().catch(() => ({})) : {};
      setError(data.error ?? "Your interview wasn't cancelled. Check your connection and try again.");
      return;
    }
    setStep(null);
    router.refresh();
  }

  return (
    <>
      <div className="bg-white rounded-2xl shadow-sm px-5 py-4" style={{ borderLeft: "3px solid #2D8CFF" }}>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-widest" style={{ color: "#2D6FCC" }}>Upcoming interview</p>
            <p className="text-sm font-semibold mt-0.5" style={{ color: "#222" }}>Attend your admissions interview</p>
            <p className="text-sm mt-0.5" style={{ color: "#444" }}>{when} (New Zealand time)</p>
            <p className="text-xs mt-0.5" style={{ color: "#888" }}>
              {zoomLink ? "Online, on Zoom. Join a few minutes early to check your audio and video." : location ? `In person · ${location}` : "In person"}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {zoomLink && (
              <a
                href={zoomLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-sm font-semibold text-white"
                style={{ backgroundColor: "#2D8CFF" }}
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 10l4.55-2.28A1 1 0 0121 8.62v6.76a1 1 0 01-1.45.9L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
                Join
              </a>
            )}
            <Button size="sm" variant="secondary" onClick={open}>Can&apos;t make it?</Button>
          </div>
        </div>
      </div>

      <Modal
        isOpen={step !== null}
        onClose={() => !isBusy && setStep(null)}
        title={step === "reschedule" || step === "rescheduled" ? "Reschedule your interview" : step === "cancel" ? "Cancel your interview?" : "Can't make your interview?"}
        size="md"
      >
        {step === "choose" && (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-text-muted">Your interview is on {when}. What would you like to do?</p>
            <button
              type="button"
              onClick={() => setStep("reschedule")}
              className="text-left rounded-xl px-4 py-3.5 transition-colors hover:bg-black/[0.02]"
              style={{ border: "1.5px solid rgba(0,0,0,0.1)" }}
            >
              <span className="block text-sm font-semibold" style={{ color: "#114E3B" }}>Reschedule</span>
              <span className="block text-xs mt-0.5" style={{ color: "#777" }}>Ask the admissions team for a different time.</span>
            </button>
            <button
              type="button"
              onClick={() => setStep("cancel")}
              className="text-left rounded-xl px-4 py-3.5 transition-colors hover:bg-black/[0.02]"
              style={{ border: "1.5px solid rgba(0,0,0,0.1)" }}
            >
              <span className="block text-sm font-semibold" style={{ color: "#B91C1C" }}>Cancel meeting</span>
              <span className="block text-xs mt-0.5" style={{ color: "#777" }}>Cancel your interview without booking a new time.</span>
            </button>
          </div>
        )}

        {step === "reschedule" && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="reschedule-message" className="text-sm font-semibold text-text">Message to the admissions team</label>
              <textarea
                id="reschedule-message"
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full px-4 py-2.5 rounded-lg text-sm text-text focus:outline-none"
                style={{ backgroundColor: "#F8F8F6", border: "1.5px solid rgba(0,0,0,0.1)" }}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="reschedule-time" className="text-sm font-semibold text-text">When would you like the interview to take place?</label>
              <input
                id="reschedule-time"
                type="text"
                value={preferredTime}
                onChange={(e) => setPreferredTime(e.target.value)}
                placeholder="e.g. Any weekday morning next week"
                className="w-full px-4 py-2.5 rounded-lg text-sm text-text focus:outline-none"
                style={{ backgroundColor: "#F8F8F6", border: "1.5px solid rgba(0,0,0,0.1)" }}
              />
            </div>
            <p className="text-xs" style={{ color: "#888" }}>Your interview stays booked until the admissions team confirms a new time.</p>
            {error && <p role="alert" className="text-sm text-red-flag">{error}</p>}
            <div className="flex gap-3 justify-end">
              <Button variant="ghost" onClick={() => setStep("choose")} disabled={isBusy}>Back</Button>
              <Button onClick={sendReschedule} isLoading={isBusy}>Send message</Button>
            </div>
          </div>
        )}

        {step === "rescheduled" && (
          <div className="flex flex-col gap-4">
            <p className="text-sm" style={{ color: "#333" }}>
              Your message has been sent. The admissions team will reply in Messages with a new time.
            </p>
            <div className="flex gap-3 justify-end">
              <Link href="/messages" className="text-sm font-semibold px-4 py-2 rounded-lg" style={{ color: "#114E3B" }}>Go to Messages</Link>
              <Button onClick={() => setStep(null)}>Done</Button>
            </div>
          </div>
        )}

        {step === "cancel" && (
          <div className="flex flex-col gap-4">
            <div role="alert" className="rounded-lg px-4 py-3 text-sm" style={{ backgroundColor: "#FDECEA", color: "#8B1E14", border: "1px solid rgba(192,57,43,0.25)" }}>
              <p className="font-semibold">Cancelling your interview means you won&apos;t be able to progress in your enrolment.</p>
              <p className="mt-1">The interview is a required step in your application.</p>
            </div>
            <p className="text-sm" style={{ color: "#444" }}>
              If you&apos;d like to talk about your situation first, email the admissions team at{" "}
              <a href={`mailto:${ADMISSIONS_EMAIL}`} className="font-semibold underline" style={{ color: "#114E3B" }}>{ADMISSIONS_EMAIL}</a>.
            </p>
            {error && <p role="alert" className="text-sm text-red-flag">{error}</p>}
            <div className="flex gap-3 justify-end flex-wrap">
              <Button variant="ghost" onClick={() => setStep("choose")} disabled={isBusy}>Back</Button>
              <Button variant="danger" onClick={confirmCancel} isLoading={isBusy}>Cancel my interview</Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
