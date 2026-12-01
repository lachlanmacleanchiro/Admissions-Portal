import { prisma } from "@/lib/prisma";

/** The card payment link domestic students use to pay their enrolment deposit (Settings → General). */
export async function getDepositPaymentLink(): Promise<string | null> {
  const settings = await prisma.appSettings.findUnique({ where: { id: "singleton" }, select: { depositPaymentLink: true } });
  return settings?.depositPaymentLink ?? null;
}
