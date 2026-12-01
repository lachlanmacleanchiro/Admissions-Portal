import { auth } from "@/lib/auth";
import { redirect, notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requirePermission, hasPermission } from "@/lib/permissions";
import { Badge } from "@/components/ui/Badge";
import { DEFAULT_DEPOSIT_AMOUNT, OFFER_STATUS_BADGE, OFFER_STATUS_LABELS, formatNzd } from "@/lib/offers";
import { NewOfferButton } from "./NewOfferButton";
import { OfferDetailsButton, type OfferDetails } from "./OfferDetailsButton";

const GRID = "grid items-center gap-4 grid-cols-[minmax(0,2.2fr)_minmax(0,1.3fr)_110px_130px_170px_60px]";

const DEPOSIT_LABELS = {
  NOT_PAID: { label: "Not paid", variant: "muted" },
  PENDING_REVIEW: { label: "Awaiting confirmation", variant: "gold" },
  PAID: { label: "Received", variant: "green" },
} as const;

function formatDate(date: Date) {
  return new Date(date).toLocaleDateString("en-NZ", { day: "numeric", month: "short", year: "numeric" });
}

/** Document-style tile for an offer row, like a file manager icon. */
function OfferIcon({ conditional }: { conditional: boolean }) {
  const color = conditional ? "#b07d1f" : "#114E3B";
  return (
    <div className="flex-shrink-0 w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: `${color}14`, color }} aria-hidden="true">
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M7 3h7l5 5v12a1 1 0 01-1 1H7a1 1 0 01-1-1V4a1 1 0 011-1zM14 3v5h5M9 13h6M9 17h4" />
      </svg>
    </div>
  );
}

export default async function ApplicantOfferPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  if (!session?.user || session.user.role !== "STAFF") redirect("/login");
  requirePermission(session, "VIEW_APPLICANTS");

  const app = await prisma.application.findUnique({
    where: { id },
    select: {
      id: true,
      category: true,
      depositStatus: true,
      intakeYear: { select: { year: true } },
      offers: {
        orderBy: { issuedAt: "desc" },
        include: {
          conditions: { orderBy: { createdAt: "asc" }, select: { id: true, conditionText: true, status: true } },
          issuedBy: { select: { firstName: true, lastName: true } },
        },
      },
    },
  });
  if (!app) notFound();

  const canManage = hasPermission(session, "ADVANCE_APPLICATION_STAGE");
  const lastLinkOffer = app.category === "DOMESTIC"
    ? await prisma.offer.findFirst({ where: { paymentLink: { not: null } }, orderBy: { issuedAt: "desc" }, select: { paymentLink: true } })
    : null;

  // The deposit belongs to the application, so it's shown against the latest accepted offer only.
  const acceptedOfferId = app.offers.find((o) => o.responseStatus === "ACCEPTED")?.id;

  const offers: OfferDetails[] = app.offers.map((o) => {
    const category = o.formCategory ?? app.category;
    return {
      id: o.id,
      type: o.type,
      responseStatus: o.responseStatus,
      category,
      academicYear: o.academicYear ?? app.intakeYear.year,
      depositAmount: o.depositAmount ?? DEFAULT_DEPOSIT_AMOUNT[category],
      paymentLink: o.paymentLink,
      issuedAt: o.issuedAt.toISOString(),
      issuedBy: `${o.issuedBy.firstName} ${o.issuedBy.lastName}`,
      acceptanceDeadline: o.acceptanceDeadline?.toISOString() ?? null,
      respondedAt: o.respondedAt?.toISOString() ?? null,
      notes: o.notes,
      signedName: o.signedName,
      signedEmail: o.signedEmail,
      signatureImage: o.signatureImage,
      depositAcknowledged: o.depositAcknowledged,
      conditions: o.conditions,
    };
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold" style={{ color: "#222" }}>Offer</h2>
          <p className="text-xs mt-0.5" style={{ color: "#888" }}>
            {app.category === "DOMESTIC" ? "Domestic response form · deposit by card" : "International response form · deposit by wire transfer"}
          </p>
        </div>
        {canManage && (
          <NewOfferButton
            applicationId={id}
            category={app.category}
            defaultAcademicYear={app.intakeYear.year}
            lastPaymentLink={lastLinkOffer?.paymentLink ?? null}
            hasPendingOffer={app.offers.some((o) => o.responseStatus === "PENDING")}
          />
        )}
      </div>

      <section aria-labelledby="offers-heading">
        <h3 id="offers-heading" className="text-[11px] font-semibold uppercase tracking-widest mb-3" style={{ color: "#999" }}>
          All offers
          <span className="ml-2 font-normal normal-case tracking-normal" style={{ color: "#bbb" }}>{offers.length}</span>
        </h3>
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden overflow-x-auto">
          {offers.length === 0 ? (
            <div className="px-5 py-16 text-center">
              <p className="text-sm" style={{ color: "#888" }}>No offers sent yet.</p>
              {canManage && <p className="text-xs mt-1" style={{ color: "#aaa" }}>Use the + button to send this student an offer.</p>}
            </div>
          ) : (
            <div className="min-w-[860px]">
              <div
                className={`${GRID} px-5 py-2.5 text-[10px] font-semibold uppercase tracking-widest`}
                style={{ backgroundColor: "#F8F8F6", borderBottom: "1px solid rgba(0,0,0,0.06)", color: "#888" }}
              >
                <span>Offer</span>
                <span>Sent</span>
                <span>Respond by</span>
                <span>Response</span>
                <span>Deposit</span>
                <span className="text-right">Actions</span>
              </div>
              {offers.map((o, i) => {
                const deposit = o.id === acceptedOfferId ? DEPOSIT_LABELS[app.depositStatus] : null;
                const conditionsMet = o.conditions.filter((c) => c.status !== "PENDING").length;
                return (
                  <div
                    key={o.id}
                    className={`${GRID} px-5 py-3`}
                    style={{ borderBottom: i < offers.length - 1 ? "1px solid rgba(0,0,0,0.05)" : "none" }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <OfferIcon conditional={o.type === "CONDITIONAL"} />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate" style={{ color: "#222" }}>
                          {o.type === "CONDITIONAL" ? "Conditional" : "Unconditional"} offer · {o.academicYear}
                        </p>
                        <p className="text-xs truncate" style={{ color: "#999" }}>
                          {formatNzd(o.depositAmount)} deposit
                          {o.conditions.length > 0 ? ` · ${conditionsMet}/${o.conditions.length} conditions met` : ""}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs truncate" style={{ color: "#666" }} title={o.issuedBy}>
                      {formatDate(new Date(o.issuedAt))}
                      <span className="block truncate" style={{ color: "#aaa" }}>{o.issuedBy}</span>
                    </span>
                    <span className="text-xs" style={{ color: "#888" }}>
                      {o.acceptanceDeadline ? formatDate(new Date(o.acceptanceDeadline)) : "—"}
                    </span>
                    <span>
                      <Badge variant={OFFER_STATUS_BADGE[o.responseStatus]}>{OFFER_STATUS_LABELS[o.responseStatus]}</Badge>
                      {o.respondedAt && o.responseStatus !== "PENDING" && o.responseStatus !== "EXPIRED" && (
                        <span className="block text-[11px] mt-0.5" style={{ color: "#aaa" }}>{formatDate(new Date(o.respondedAt))}</span>
                      )}
                    </span>
                    <span>
                      {deposit ? <Badge variant={deposit.variant}>{deposit.label}</Badge> : <span className="text-xs" style={{ color: "#ccc" }}>—</span>}
                    </span>
                    <div className="flex items-center justify-end">
                      <OfferDetailsButton
                        applicationId={id}
                        offer={o}
                        canManage={canManage}
                        depositStatus={o.id === acceptedOfferId ? app.depositStatus : null}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
