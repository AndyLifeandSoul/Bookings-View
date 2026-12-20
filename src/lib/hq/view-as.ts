import crypto from "node:crypto";

/**
 * "View as venue" for HQ: an HQ login looks at one company's app exactly as
 * its owner would, to help with a support request. Read-only: proxy.ts
 * refuses every change while the cookie is set, and each start is logged
 * in HQ's activity. The cookie is signed and tied to the HQ login that set
 * it, and lasts an hour.
 */
export const VIEW_AS_COOKIE = "bmi_hq_view";
const HOUR = 60 * 60;

function sign(payload: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("AUTH_SECRET is missing or too short.");
  return crypto.createHmac("sha256", secret).update(`hq-view:${payload}`).digest("base64url");
}

export function viewAsCookieValue(staffUserId: string, companyId: string, nowSec = Math.floor(Date.now() / 1000)): string {
  const payload = `${staffUserId}:${companyId}:${nowSec + HOUR}`;
  return `${payload}.${sign(payload)}`;
}

/** The company being viewed, if the cookie is genuine, unexpired and set by this login. */
export function readViewAs(value: string | undefined, staffUserId: string, nowSec = Math.floor(Date.now() / 1000)): string | null {
  if (!value) return null;
  const dot = value.lastIndexOf(".");
  if (dot < 0) return null;
  const payload = value.slice(0, dot);
  const sig = value.slice(dot + 1);
  let expected: string;
  try {
    expected = sign(payload);
  } catch {
    return null;
  }
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const [uid, companyId, exp] = payload.split(":");
  if (uid !== staffUserId || !companyId || Number(exp) < nowSec) return null;
  return companyId;
}

/** Requests that change nothing, or that leave the view: everything else is refused while viewing. */
export function allowedWhileViewing(method: string, pathname: string): boolean {
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;
  // Help feedback changes nothing for the venue; it's simply not counted while HQ is looking.
  return pathname.startsWith("/hq") || pathname === "/api/auth/logout" || pathname === "/api/help/feedback";
}
