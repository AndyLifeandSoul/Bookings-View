import crypto from "node:crypto";
import { bumpCounter, clientIp, peekCounter } from "@/lib/rate-limit-store";

/**
 * Checks a shared secret sent by another service (scheduled jobs, the staff
 * app, OTTO), audits D9 and H7:
 *
 *  - compared in constant time, so response timing can't leak it a
 *    character at a time;
 *  - an address with 10 wrong secrets in 15 minutes is refused for the
 *    rest of that window, before any comparison;
 *  - for the internal APIs (`internal: true`), INTERNAL_IP_ALLOWLIST (a
 *    comma-separated list of addresses) limits which addresses may call at
 *    all, when it's set. Leave it unset to allow any address with the
 *    secret.
 */
const FAIL_LIMIT = 10;
const FAIL_WINDOW_MS = 15 * 60 * 1000;

export function secretsMatch(provided: string | null | undefined, expected: string): boolean {
  if (!provided) return false;
  const a = crypto.createHash("sha256").update(provided).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export async function secretOk(
  request: Request,
  provided: string | null | undefined,
  expected: string,
  opts: { internal?: boolean } = {},
): Promise<boolean> {
  const ip = clientIp(request);
  if (opts.internal) {
    const allow = (process.env.INTERNAL_IP_ALLOWLIST ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    if (allow.length > 0 && !allow.includes(ip)) return false;
  }
  if ((await peekCounter("secret-fail", ip, FAIL_WINDOW_MS)) >= FAIL_LIMIT) return false;
  if (secretsMatch(provided, expected)) return true;
  await bumpCounter("secret-fail", ip, FAIL_WINDOW_MS);
  return false;
}
