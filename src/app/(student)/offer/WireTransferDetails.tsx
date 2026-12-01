import { INTERNATIONAL_BANK_DETAILS } from "@/lib/offers";

/** International deposit wire instructions, with the student's payment reference called out. */
export function WireTransferDetails({ amount, reference }: { amount: string; reference: string }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm leading-relaxed" style={{ color: "#333" }}>
        Please pay your <strong>{amount}</strong> deposit by international wire transfer to the account below.
      </p>
      <div
        className="rounded-xl px-4 py-3 text-sm"
        style={{ backgroundColor: "#FFF8ED", border: "1px solid rgba(199,154,59,0.35)", color: "#5c4510" }}
      >
        <p className="font-semibold">Use your first and last name as the payment reference</p>
        <p className="mt-1">
          Reference: <strong className="text-base break-words" style={{ color: "#222" }}>{reference}</strong>
        </p>
        <p className="text-xs mt-1">This is how we match your transfer to your application.</p>
      </div>
      <dl
        className="rounded-xl p-4 grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-x-6 gap-y-1 sm:gap-y-2 text-sm"
        style={{ backgroundColor: "#F8F8F6", border: "1px solid rgba(0,0,0,0.06)" }}
      >
        {[...INTERNATIONAL_BANK_DETAILS, { label: "Payment reference", value: reference }].map((d) => (
          <div key={d.label} className="contents">
            <dt className="text-xs sm:text-sm mt-2 sm:mt-0" style={{ color: "#888" }}>{d.label}</dt>
            <dd className="font-medium break-words" style={{ color: "#222" }}>{d.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
