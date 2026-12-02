"use client";

import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { storeResumedApplication } from "@/lib/resumeHandoff";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [unverified, setUnverified] = useState(false);
  const [resendStatus, setResendStatus] = useState<"idle" | "sending" | "sent">("idle");

  // The "your application is saved" email links here with the email filled in.
  useEffect(() => {
    const prefill = new URLSearchParams(window.location.search).get("email");
    if (prefill) setEmail(prefill);
  }, []);

  /**
   * No portal account matched: the same email + password may belong to an application
   * that was saved but not submitted. If so, open it in the application form.
   */
  async function tryResumeSavedApplication(): Promise<"opened" | "locked" | "none"> {
    const res = await fetch("/api/apply/draft/resume", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim(), password }),
    }).catch(() => null);
    if (!res) return "none";
    const data = await res.json().catch(() => ({}));
    if (res.status === 423) {
      setError(data.error ?? "Too many attempts. Try again later.");
      return "locked";
    }
    if (!res.ok) return "none";
    storeResumedApplication({ ...data, password });
    router.push("/apply");
    return "opened";
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setUnverified(false);
    setResendStatus("idle");
    setIsLoading(true);

    const result = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });

    setIsLoading(false);

    if (result?.error) {
      if (result.code === "EMAIL_NOT_VERIFIED") {
        setError("Please verify your email before signing in. Check your inbox for the verification link.");
        setUnverified(true);
      } else if (result.code === "ACCOUNT_DELETION_REQUESTED") {
        setError("This account is pending deletion. Please contact Support@nzcc.ac.nz.");
      } else {
        setIsLoading(true);
        const resumed = await tryResumeSavedApplication();
        if (resumed === "opened") return;
        setIsLoading(false);
        if (resumed === "none") setError("Invalid email or password.");
      }
      return;
    }

    router.push("/admin");
    router.refresh();
  }

  async function handleResend() {
    setResendStatus("sending");
    await fetch("/api/resend-verification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    setResendStatus("sent");
  }

  return (
    <div className="min-h-screen flex flex-col bg-surface">
      <div className="w-full bg-green h-8" />
      <div className="flex-1 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <Image
            src="/nzcc-ws-logo-black.png"
            alt="New Zealand College of Chiropractic"
            width={320}
            height={108}
            className="mx-auto mb-6"
          />
          <h1 className="font-serif text-2xl font-bold text-text">Applicant Portal</h1>
          <p className="text-sm text-text-muted mt-1">Sign in to your account</p>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-8">
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <Input
              label="Email address"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
            <Input
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />

            {error && (
              <div className="text-sm text-red-flag bg-red-flag/5 border border-red-flag/20 rounded-lg px-3 py-2">
                <p>{error}</p>
                {unverified && (
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={resendStatus !== "idle"}
                    className="mt-1.5 font-semibold underline disabled:opacity-60"
                  >
                    {resendStatus === "sent" ? "Verification email sent" : resendStatus === "sending" ? "Sending…" : "Resend verification email"}
                  </button>
                )}
              </div>
            )}

            <Button type="submit" isLoading={isLoading} className="w-full justify-center">
              Sign in
            </Button>
          </form>

          <div className="mt-4 flex items-center justify-between text-sm">
            <Link href="/forgot-password" className="text-text-muted hover:text-green transition-colors">
              Forgot password?
            </Link>
            <Link href="/apply" className="text-green hover:text-green-dark transition-colors font-semibold">
              Apply now
            </Link>
          </div>
          <p className="mt-4 pt-4 text-xs text-center text-text-muted" style={{ borderTop: "1px solid rgba(0,0,0,0.06)" }}>
            Saved an application to finish later? Sign in above with the same email and password to carry on where you left off.
          </p>
        </div>
      </div>
      </div>
      <footer className="text-center text-xs text-text-light py-4">
        Designed by Kinetics Group
      </footer>
    </div>
  );
}
