import Image from "next/image";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { ApplyWizard } from "./ApplyWizard";

export const dynamic = "force-dynamic";

export default async function ApplyPage() {
  const openIntakeYears = await prisma.intakeYear.findMany({
    where: { isOpenForApplications: true, isArchived: false },
    orderBy: { year: "asc" },
    select: { id: true, year: true, label: true },
  });

  return (
    <div className="min-h-screen flex flex-col bg-surface">
      <div className="w-full bg-green h-8" />
      <div className="flex-1 flex flex-col items-center px-3 sm:px-4 py-6 sm:py-10">
        <div className="w-full max-w-2xl">
          <div className="text-center mb-6 sm:mb-8">
            <Image
              src="/nzcc-ws-logo-black.png"
              alt="New Zealand College of Chiropractic"
              width={280}
              height={94}
              className="mx-auto mb-5 sm:mb-6 w-52 sm:w-[280px] h-auto"
            />
            <h1 className="font-serif text-xl sm:text-2xl font-bold text-text">Apply to the New Zealand College of Chiropractic</h1>
            <p className="text-sm text-text-muted mt-1">Bachelor of Chiropractic — Online Application</p>
            <p className="text-sm mt-3" style={{ color: "#555" }}>
              Already applied, or saved an application to finish later?{" "}
              <Link href="/login" className="font-semibold underline" style={{ color: "#114E3B" }}>
                Sign in
              </Link>
              .
            </p>
          </div>

          <ApplyWizard openIntakeYears={openIntakeYears} />
        </div>
      </div>
      <footer className="text-center text-xs text-text-light py-4">
        Designed by Kinetics Group
      </footer>
    </div>
  );
}
