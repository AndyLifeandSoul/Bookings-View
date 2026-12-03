import { prisma } from "@/lib/db/client";

/**
 * Rate limit counters in Postgres (RateLimitBucket), shared with the guest
 * app's table, so they survive deploys and are shared by every instance
 * (audit H10). One row per limit, caller and fixed time window; the
 * increment is a single atomic upsert.
 *
 * If the database can't be reached the counter reads as 0: sign-in would
 * fail on its own database work anyway.
 */

/**
 * The caller's real address. Railway's edge sets X-Real-IP itself;
 * X-Forwarded-For can be written by the sender, so only its last hop (the
 * one Railway appended) is a fallback (audit H1).
 */
export function clientIp(request: Request): string {
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const hops = xff.split(",").map((h) => h.trim()).filter(Boolean);
    if (hops.length > 0) return hops[hops.length - 1]!;
  }
  return "unknown";
}

function keyFor(name: string, id: string, windowMs: number, now = Date.now()) {
  const window = Math.floor(now / windowMs);
  return { key: `${name}:${id}:${window}`.slice(0, 500), resetAt: (window + 1) * windowMs };
}

export async function bumpCounter(name: string, id: string, windowMs: number): Promise<number> {
  const now = Date.now();
  const { key, resetAt } = keyFor(name, id, windowMs, now);
  try {
    const row = await prisma.rateLimitBucket.upsert({
      where: { key },
      create: { key, count: 1, expiresAt: new Date(resetAt) },
      update: { count: { increment: 1 } },
      select: { count: true },
    });
    if (Math.random() < 0.05) {
      prisma.rateLimitBucket.deleteMany({ where: { expiresAt: { lt: new Date(now) } } }).catch(() => {});
    }
    return row.count;
  } catch (err) {
    console.error("[rate-limit] counter unavailable", name, err);
    return 0;
  }
}

export async function peekCounter(name: string, id: string, windowMs: number): Promise<number> {
  try {
    const row = await prisma.rateLimitBucket.findUnique({ where: { key: keyFor(name, id, windowMs).key }, select: { count: true } });
    return row?.count ?? 0;
  } catch {
    return 0;
  }
}

/** Clears every window of one counter, e.g. an owner unlocking a login. */
export async function clearCounters(name: string, id: string): Promise<void> {
  await prisma.rateLimitBucket.deleteMany({ where: { key: { startsWith: `${name}:${id}:` } } }).catch(() => {});
}
