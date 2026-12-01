import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { IntakeYearForm } from "./IntakeYearForm";
import { SettingsNav } from "./SettingsNav";
import { DepositPaymentLinkForm } from "./DepositPaymentLinkForm";
import { getDepositPaymentLink } from "@/lib/paymentSettings";

export default async function SettingsPage() {
  const session = await auth();
  if (!session?.user || session.user.role !== "STAFF" || !session.user.isGlobalAdmin) redirect("/admin");

  const [intakeYears, applicationErrors, depositPaymentLink] = await Promise.all([
    prisma.intakeYear.findMany({ orderBy: { year: "desc" } }),
    prisma.applicationErrorLog.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    getDepositPaymentLink(),
  ]);

  return (
    <div className="px-8 py-7 w-full">
      <h1 className="font-serif text-2xl text-text mb-4">Settings</h1>
      <SettingsNav />

      <section>
        <h2 className="font-serif text-lg text-text mb-4">Intake Years</h2>
        <IntakeYearForm intakeYears={intakeYears} />
      </section>

      <section className="mt-10">
        <h2 className="font-serif text-lg text-text mb-4">Offers</h2>
        <DepositPaymentLinkForm initialLink={depositPaymentLink} />
      </section>

      <section className="mt-10">
        <h2 className="font-serif text-lg text-text mb-1">Application Submission Errors</h2>
        <p className="text-sm text-text-muted mb-4">
          Errors captured when a student's application form fails to submit. Most recent 50 shown.
        </p>
        {applicationErrors.length === 0 ? (
          <p className="text-sm text-text-muted">No errors recorded.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {applicationErrors.map((e) => (
              <details key={e.id} className="bg-white rounded-lg shadow-sm p-4 text-sm">
                <summary className="cursor-pointer font-medium text-text">
                  {new Date(e.createdAt).toLocaleString("en-NZ")} — {e.message}
                  {e.email && <span className="text-text-muted font-normal"> ({e.email})</span>}
                </summary>
                <p className="text-xs text-text-muted mt-2">Source: {e.source}</p>
                {e.stack && (
                  <pre className="text-xs text-text-muted mt-2 whitespace-pre-wrap bg-surface rounded p-3 overflow-x-auto">
                    {e.stack}
                  </pre>
                )}
              </details>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
