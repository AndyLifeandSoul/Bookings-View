import { prisma } from "@/lib/db/client";
import type { Prisma } from "@/generated/prisma";

/**
 * Runs `fn` in a transaction holding a lock on one venue's night (audit
 * D3). The guest site takes the same lock (same key format, see
 * lifeandsoul-bookings' create-booking.ts) before it writes a booking, so a
 * table check and the write that relies on it can't interleave with
 * another booking for the same venue and date, from either app. Other
 * venues and other dates are never held up.
 *
 * pg_advisory_xact_lock is released automatically when the transaction
 * commits or rolls back.
 */
export function venueDayLockKey(venueId: string, date: Date): string {
  return `bookmein:${venueId}:${date.toISOString().slice(0, 10)}`;
}

export async function withVenueDayLock<T>(venueId: string, date: Date, fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${venueDayLockKey(venueId, date)}))`;
      return fn(tx);
    },
    { timeout: 15_000, maxWait: 10_000 },
  );
}
