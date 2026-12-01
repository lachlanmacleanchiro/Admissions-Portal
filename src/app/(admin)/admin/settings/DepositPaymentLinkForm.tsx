"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";

export function DepositPaymentLinkForm({ initialLink }: { initialLink: string | null }) {
  const router = useRouter();
  const [link, setLink] = useState(initialLink ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const isDirty = link.trim() !== (initialLink ?? "");

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    setError("");
    setSaved(false);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ depositPaymentLink: link }),
    });
    setIsSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "The link wasn't saved. Try again.");
      return;
    }
    setSaved(true);
    router.refresh();
  }

  return (
    <form onSubmit={handleSave} className="bg-white rounded-2xl shadow-sm p-5 max-w-2xl">
      <label htmlFor="deposit-payment-link" className="block text-sm font-medium text-text mb-1">
        Deposit card payment link
      </label>
      <p className="text-xs mb-3" style={{ color: "#888" }}>
        Domestic students see this link in Part B of the offer form when they accept. Changing it updates every offer still waiting on a response.
      </p>
      <div className="flex flex-col sm:flex-row gap-3">
        <input
          id="deposit-payment-link"
          type="url"
          inputMode="url"
          placeholder="https://"
          value={link}
          onChange={(e) => {
            setLink(e.target.value);
            setSaved(false);
          }}
          aria-invalid={!!error}
          aria-describedby={error ? "deposit-payment-link-error" : undefined}
          className="flex-1 px-3 py-2.5 text-sm rounded-lg"
          style={{ backgroundColor: "#F8F8F6", border: "1.5px solid rgba(0,0,0,0.1)" }}
        />
        <Button type="submit" isLoading={isSaving} disabled={!isDirty}>
          Save link
        </Button>
      </div>
      {error && <p id="deposit-payment-link-error" role="alert" className="text-xs text-red-flag mt-2">{error}</p>}
      {saved && !error && <p role="status" className="text-xs mt-2" style={{ color: "#114E3B" }}>Saved.</p>}
      {!initialLink && !error && !saved && (
        <p className="text-xs mt-2" style={{ color: "#8a6416" }}>No link set yet — domestic offers can't be sent until one is added.</p>
      )}
    </form>
  );
}
