import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import Image from "next/image";
import { prisma } from "@/lib/prisma";
import { getDepositPaymentLink } from "@/lib/paymentSettings";
import { Badge } from "@/components/ui/Badge";
import { Letterhead } from "@/components/shared/Letterhead";
import { OfferConditionCard } from "./OfferConditionCard";
import { OfferResponseForm } from "./OfferResponseForm";
import { WireTransferDetails } from "./WireTransferDetails";
import {
  DEFAULT_DEPOSIT_AMOUNT,
  OFFER_STATUS_BADGE,
  OFFER_STATUS_LABELS,
  formatNzd,
  offerFormTitle,
  offerResponseOptions,
  optionForStatus,
  wireReference,
} from "@/lib/offers";

function longDate(date: Date) {
  return new Date(date).toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric" });
}

export default async function OfferPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const application = await prisma.application.findUnique({
    where: { studentId: session.user.id },
    select: {
      id: true,
      category: true,
      depositStatus: true,
      depositPaidAt: true,
      intakeYear: { select: { year: true } },
      student: { select: { firstName: true, lastName: true, email: true } },
    },
  });
  if (!application) return <div className="p-8 text-text-muted">Application not found.</div>;

  const offer = await prisma.offer.findFirst({
    where: { applicationId: application.id, responseStatus: { not: "EXPIRED" } },
    orderBy: { issuedAt: "desc" },
    include: {
      conditions: {
        include: { evidenceDocuments: { orderBy: { uploadedAt: "desc" } } },
      },
    },
  });

  if (!offer) {
    return (
      <div className="px-4 sm:px-8 py-8 max-w-2xl">
        <p className="text-xs font-semibold tracking-widest uppercase text-text-muted mb-1">Enrolment</p>
        <h1 className="font-serif text-3xl text-text mb-2">Your Offer</h1>
        <p className="text-sm text-text-muted">You don't have an offer yet. Check back once your application has been reviewed.</p>
      </div>
    );
  }

  const category = offer.formCategory ?? application.category;
  const academicYear = offer.academicYear ?? application.intakeYear.year;
  const depositAmount = offer.depositAmount ?? DEFAULT_DEPOSIT_AMOUNT[category];
  const isPending = offer.responseStatus === "PENDING";
  const chosenOption = optionForStatus(offer.responseStatus);
  const chosenLabel = offerResponseOptions(category, academicYear).find((o) => o.value === chosenOption)?.label;

  return (
    <div className="px-0 sm:px-8 py-0 sm:py-8 max-w-3xl">
      <article className="bg-white sm:rounded-2xl shadow-sm overflow-hidden">
        {/* Form header */}
        <header className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 px-4 sm:px-8 py-5 sm:py-6" style={{ backgroundColor: "#00733F" }}>
          <Image src="/nzcc-logo-white.png" alt="New Zealand College of Chiropractic" width={130} height={40} className="flex-shrink-0" />
          <h1 className="text-lg sm:text-2xl leading-snug text-white">{offerFormTitle(category, academicYear)}</h1>
        </header>

        <div className="px-4 sm:px-8 pt-5 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-sm font-semibold" style={{ color: "#222" }}>
            {offer.type === "CONDITIONAL" ? "Conditional offer of place" : "Unconditional offer of place"}
          </span>
          <Badge variant={OFFER_STATUS_BADGE[offer.responseStatus]}>{OFFER_STATUS_LABELS[offer.responseStatus]}</Badge>
        </div>
        {isPending && offer.acceptanceDeadline && (
          <p className="px-4 sm:px-8 pt-1 text-sm text-text-muted">
            Please respond by <strong>{longDate(offer.acceptanceDeadline)}</strong>.
          </p>
        )}
        {offer.letterMarkdown && (
          <details open={isPending} className="mx-4 sm:mx-8 mt-5 rounded-xl" style={{ backgroundColor: "#F3F3F0" }}>
            <summary className="px-4 py-3 text-sm font-semibold cursor-pointer" style={{ color: "#114E3B" }}>Your offer letter</summary>
            <div className="px-2 sm:px-3 pb-3">
              <Letterhead markdown={offer.letterMarkdown} title={offer.letterTitle} />
            </div>
          </details>
        )}
        {(offer.conditions.length > 0 || offer.notes) && (
          <div className="px-4 sm:px-8 pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-widest mb-3" style={{ color: "#999" }}>
              {offer.type === "CONDITIONAL" ? "Conditions of your offer" : "Notes from the admissions team"}
            </p>
            {offer.notes && (
              <p
                className="text-sm leading-relaxed whitespace-pre-line rounded-lg px-4 py-3 mb-3"
                style={{ backgroundColor: "#FFF8ED", border: "1px solid rgba(199,154,59,0.3)", color: "#5c4510" }}
              >
                {offer.notes}
              </p>
            )}
            <div className="flex flex-col gap-3">
              {offer.conditions.map((c) => (
                <OfferConditionCard
                  key={c.id}
                  condition={{ ...c, satisfiedAt: c.satisfiedAt ? c.satisfiedAt.toISOString() : null }}
                  canUpload={isPending || offer.responseStatus === "ACCEPTED"}
                />
              ))}
            </div>
          </div>
        )}

        {isPending ? (
          <OfferResponseForm
            offerId={offer.id}
            category={category}
            academicYear={academicYear}
            depositAmount={depositAmount}
            paymentLink={(await getDepositPaymentLink()) ?? offer.paymentLink}
            defaultName={`${application.student.firstName} ${application.student.lastName}`}
            defaultEmail={application.student.email}
            paymentReference={wireReference(application.student.firstName, application.student.lastName)}
          />
        ) : (
          <section aria-labelledby="submitted-heading" className="px-4 sm:px-8 py-6 flex flex-col gap-4">
            <h2 id="submitted-heading" className="font-serif text-lg text-text">Your response</h2>
            {chosenLabel ? (
              <p className="text-sm rounded-lg px-4 py-3" style={{ backgroundColor: "#EEF5F1", color: "#114E3B" }}>{chosenLabel}</p>
            ) : (
              <p className="text-sm text-text-muted">This offer is {OFFER_STATUS_LABELS[offer.responseStatus].toLowerCase()}.</p>
            )}

            {offer.responseStatus === "ACCEPTED" && (
              <div className="flex flex-wrap items-center gap-2 text-sm" style={{ color: "#333" }}>
                <span>Enrolment deposit ({formatNzd(depositAmount)}):</span>
                {application.depositStatus === "PAID" ? (
                  <Badge variant="green">
                    Received{application.depositPaidAt ? ` ${longDate(application.depositPaidAt)}` : ""}
                  </Badge>
                ) : (
                  <Badge variant="gold">Awaiting confirmation from the College</Badge>
                )}
              </div>
            )}

            {offer.responseStatus === "ACCEPTED" && category === "INTERNATIONAL" && application.depositStatus !== "PAID" && (
              <details className="rounded-xl px-4 py-3" style={{ border: "1px solid rgba(0,0,0,0.08)" }}>
                <summary className="text-sm font-semibold cursor-pointer" style={{ color: "#114E3B" }}>Wire transfer instructions</summary>
                <div className="mt-3">
                  <WireTransferDetails
                    amount={formatNzd(depositAmount)}
                    reference={wireReference(application.student.firstName, application.student.lastName)}
                  />
                </div>
              </details>
            )}

            {offer.signedName && (
              <p className="text-sm text-text-muted">
                Signed by <strong className="text-text">{offer.signedName}</strong>
                {offer.respondedAt ? ` on ${longDate(offer.respondedAt)}` : ""}.
              </p>
            )}
            {offer.signatureImage && (
              <div className="rounded-lg p-2 max-w-md" style={{ border: "1px solid rgba(0,0,0,0.1)" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={offer.signatureImage} alt={`Signature of ${offer.signedName ?? "the student"}`} className="w-full max-h-32 object-contain" />
              </div>
            )}
            <p className="text-xs" style={{ color: "#888" }}>
              If you need to change your response, message the admissions team.
            </p>
          </section>
        )}
      </article>
    </div>
  );
}
