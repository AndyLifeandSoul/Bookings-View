import crypto from "node:crypto";
import { prisma } from "@/lib/db/client";
import { hashPassword } from "@/lib/auth/password";
import { passwordProblem } from "@/lib/auth/password-rules";
import { clearFailures } from "@/lib/auth/login-guard";
import { sendSystemMail } from "@/lib/email/system-mail";
import { bumpCounter } from "@/lib/rate-limit-store";

/**
 * Forgot-password links for staff logins (audit S5). The link holds a
 * random 32-byte token; only its SHA-256 hash is stored, so a database
 * read can't be turned into a working link. One use, valid for an hour,
 * and asking again replaces any earlier link.
 */
const LINK_MINUTES = 60;

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * The staff app's own address, where /reset-password lives. Only
 * STAFF_APP_URL or the live address: NEXT_PUBLIC_APP_URL on this service
 * pointed at an old Railway address, which sent reset links to a 404.
 */
function appUrl(): string {
  return (process.env.STAFF_APP_URL || "https://diary.bookmein.now").replace(/\/+$/, "");
}

/** Always behaves the same whether or not the email has a login, so it can't be used to find out who does. */
export async function requestPasswordReset(emailRaw: string, ip: string): Promise<void> {
  const email = emailRaw.trim().toLowerCase();
  if (!email.includes("@") || email.length > 254) return;
  // 5 requests per address and 3 per email an hour, so this can't be used to flood an inbox.
  if ((await bumpCounter("reset-ip", ip, 60 * 60 * 1000)) > 5) return;
  if ((await bumpCounter("reset-email", email, 60 * 60 * 1000)) > 3) return;

  const user = await prisma.staffUser.findUnique({ where: { email }, select: { id: true, name: true, email: true, active: true, venueId: true } });
  if (!user || !user.active) return;

  const token = crypto.randomBytes(32).toString("base64url");
  await prisma.$transaction([
    prisma.staffPasswordReset.deleteMany({ where: { staffUserId: user.id } }),
    prisma.staffPasswordReset.create({ data: { staffUserId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + LINK_MINUTES * 60 * 1000) } }),
  ]);
  const link = `${appUrl()}/reset-password/${token}`;
  const first = user.name.split(" ")[0] || user.name;
  await sendSystemMail({
    to: user.email,
    venueId: user.venueId,
    subject: "Reset your BookMeIn password",
    text: [
      `Hi ${first},`,
      "",
      "Someone asked to reset the password for your BookMeIn staff login. If it was you, open this link to choose a new one:",
      "",
      link,
      "",
      `The link works once and runs out in ${LINK_MINUTES} minutes. If you didn't ask, you can ignore this email; your password hasn't changed.`,
    ].join("\n"),
  });
}

export async function findValidReset(token: string): Promise<{ id: string; staffUserId: string; email: string } | null> {
  if (!/^[A-Za-z0-9_-]{30,100}$/.test(token)) return null;
  const reset = await prisma.staffPasswordReset.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, staffUserId: true, expiresAt: true, usedAt: true, staffUser: { select: { email: true, active: true } } },
  });
  if (!reset || reset.usedAt || reset.expiresAt.getTime() < Date.now() || !reset.staffUser.active) return null;
  return { id: reset.id, staffUserId: reset.staffUserId, email: reset.staffUser.email };
}

export async function completePasswordReset(token: string, password: string, confirm: string): Promise<{ error?: string; ok?: boolean }> {
  const reset = await findValidReset(token);
  if (!reset) return { error: "This link has run out or has already been used. Ask for a new one." };
  const problem = passwordProblem(password, reset.email);
  if (problem) return { error: problem };
  if (password !== confirm) return { error: "The two passwords don't match." };
  const claimed = await prisma.staffPasswordReset.updateMany({ where: { id: reset.id, usedAt: null }, data: { usedAt: new Date() } });
  if (claimed.count !== 1) return { error: "This link has already been used. Ask for a new one." };
  await prisma.staffUser.update({
    where: { id: reset.staffUserId },
    data: { passwordHash: await hashPassword(password), sessionsValidAfter: new Date() },
  });
  await clearFailures({ id: reset.staffUserId, email: reset.email });
  return { ok: true };
}
