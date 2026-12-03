import { SignJWT, jwtVerify } from "jose";
import { prisma } from "@/lib/db/client";
import { derivedKey } from "@/lib/auth/totp";
import { bumpCounter, clearCounters, clientIp, peekCounter } from "@/lib/rate-limit-store";

/**
 * Limits on guessing staff passwords and codes (audit H9, H10).
 *
 *  - Per login AND address: 5 wrong passwords or codes in 15 minutes from
 *    one address locks that login from that address only. Someone who
 *    knows a manager's email can't lock the manager out of the venue.
 *  - Per login from anywhere: 30 wrong attempts in an hour locks the login
 *    everywhere for 15 minutes (StaffUser.lockedUntil, so an owner can see
 *    and clear it), against a spread-out attack.
 *  - Per address: 30 sign-in attempts in 15 minutes, against one address
 *    trying lots of different emails.
 *
 * Unknown emails are counted exactly like real ones (keyed by the email
 * typed), so the "too many attempts" answer can't be used to find out
 * which emails have accounts. All counters are in the database
 * (rate-limit-store.ts), so they survive deploys.
 */

export const LOCK_MINUTES = 15;
const WINDOW_MS = LOCK_MINUTES * 60 * 1000;
const PAIR_LIMIT = 5;
const ACCOUNT_LIMIT = 30;
const ACCOUNT_WINDOW_MS = 60 * 60 * 1000;
const IP_LIMIT = 30;

export { clientIp };

export const TOO_MANY = `Too many attempts. Try again in ${LOCK_MINUTES} minutes.`;

function pairId(email: string, ip: string): string {
  return `${email.trim().toLowerCase()}|${ip}`;
}

/** Counts this attempt against the address; true when the address is over its limit. */
export async function ipBlocked(ip: string): Promise<boolean> {
  return (await bumpCounter("login-ip", ip, WINDOW_MS)) > IP_LIMIT;
}

/** True when this email can't be tried from this address right now (or the login is locked everywhere). */
export async function isLocked(email: string, ip: string, user?: { lockedUntil: Date | null } | null): Promise<boolean> {
  if (user?.lockedUntil && user.lockedUntil.getTime() > Date.now()) return true;
  return (await peekCounter("login-pair", pairId(email, ip), WINDOW_MS)) >= PAIR_LIMIT;
}

/** One more wrong password or code for this email from this address. */
export async function recordFailure(email: string, ip: string, user?: { id: string } | null): Promise<void> {
  await bumpCounter("login-pair", pairId(email, ip), WINDOW_MS);
  const accountCount = await bumpCounter("login-acct", email.trim().toLowerCase(), ACCOUNT_WINDOW_MS);
  if (user && accountCount >= ACCOUNT_LIMIT) {
    await prisma.staffUser.update({ where: { id: user.id }, data: { lockedUntil: new Date(Date.now() + WINDOW_MS), failedLoginCount: accountCount } });
  } else if (user) {
    await prisma.staffUser.update({ where: { id: user.id }, data: { failedLoginCount: accountCount } }).catch(() => {});
  }
}

/** An owner unlocking a login, or a good sign-in: clears every count for that email. */
export async function clearFailures(user: { id: string; email: string }): Promise<void> {
  await prisma.staffUser.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null } });
  await clearCounters("login-acct", user.email.trim().toLowerCase());
  await prisma.rateLimitBucket
    .deleteMany({ where: { key: { startsWith: `login-pair:${user.email.trim().toLowerCase()}|` } } })
    .catch(() => {});
}

/*
 * The short-lived token handed back after a correct password when a code is
 * still needed. Signed with its own derived key, not the session key, so it
 * can never be used as a session cookie to skip the code.
 */
const CHALLENGE_MINUTES = 5;

export async function createCodeChallenge(staffUserId: string): Promise<string> {
  return new SignJWT({ staffUserId, purpose: "second-step" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${CHALLENGE_MINUTES}m`)
    .sign(derivedKey("second-step-challenge"));
}

export async function readCodeChallenge(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify<{ staffUserId: string; purpose: string }>(token, derivedKey("second-step-challenge"));
    return payload.purpose === "second-step" ? payload.staffUserId : null;
  } catch {
    return null;
  }
}
