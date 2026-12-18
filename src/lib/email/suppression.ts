import { prisma } from "../db/client";

/**
 * Addresses BookMeIn has stopped emailing: they hard-bounced, or the person
 * marked our email as spam. Fed by SES events (staff app,
 * webhooks/email-events); checked before every send through SES.
 *
 * The same file lives in both repos (lifeandsoul-bookings and
 * Bookings-View); keep them identical.
 */

const clean = (email: string) => email.trim().replace(/^.*<|>.*$/g, "").toLowerCase();

export async function isSuppressed(email: string): Promise<boolean> {
  const e = clean(email);
  if (!e) return false;
  return !!(await prisma.emailSuppression.findUnique({ where: { email: e }, select: { id: true } }));
}

export async function suppress(email: string, reason: "bounce" | "complaint", detail?: string): Promise<boolean> {
  const e = clean(email);
  if (!e || !e.includes("@")) return false;
  const existing = await prisma.emailSuppression.findUnique({ where: { email: e }, select: { id: true } });
  if (existing) return false;
  await prisma.emailSuppression.create({ data: { email: e, reason, detail: detail?.slice(0, 500) } }).catch(() => null);
  return true;
}
