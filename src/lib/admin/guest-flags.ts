import { prisma } from "@/lib/db/client";
import { customerIdentity } from "./customer-record";

/**
 * Tags and allergies kept on each guest's record (Customer), looked up for
 * a list of bookings in one go, so the diary and run sheet can flag a VIP
 * or an allergy on file even when this booking didn't mention it. Uses the
 * record the booking is linked to, or the old email/phone match for a
 * booking that isn't linked yet.
 */
export async function guestFlagsFor(
  bookings: { id: string; companyId: string; customerEmail: string | null; customerPhone: string | null; customerId?: string | null }[],
): Promise<Map<string, { tags: string[]; allergies: string | null }>> {
  const ids = bookings.map((b) => ({ id: b.id, identity: customerIdentity(b.customerEmail, b.customerPhone, b.customerId ?? null, b.companyId) }));
  const linkedIds = [...new Set(ids.map((x) => x.identity?.customerId).filter((c): c is string => !!c))];
  const unlinked = ids.filter((x) => x.identity && !x.identity.customerId);
  const emails = [...new Set(unlinked.map((x) => x.identity!.email).filter((e): e is string => !!e))];
  const phones = [...new Set(unlinked.filter((x) => !x.identity!.email && x.identity!.phone).map((x) => x.identity!.phone!))];
  if (linkedIds.length === 0 && emails.length === 0 && phones.length === 0) return new Map();
  // All the bookings shown together are one venue's, so one company's.
  const companyId = bookings[0]?.companyId;
  const rows = await prisma.customer.findMany({
    where: {
      companyId,
      OR: [
        ...(linkedIds.length ? [{ id: { in: linkedIds } }] : []),
        ...(emails.length ? [{ email: { in: emails } }] : []),
        ...(phones.length ? [{ email: null, phone: { in: phones } }] : []),
      ],
    },
    select: { id: true, email: true, phone: true, tags: true, allergies: true },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const byEmail = new Map(rows.filter((r) => r.email).map((r) => [r.email!, r]));
  const byPhone = new Map(rows.filter((r) => !r.email && r.phone).map((r) => [r.phone!, r]));
  const out = new Map<string, { tags: string[]; allergies: string | null }>();
  for (const { id, identity } of ids) {
    if (!identity) continue;
    const row = identity.customerId
      ? byId.get(identity.customerId)
      : identity.email
        ? byEmail.get(identity.email)
        : identity.phone
          ? byPhone.get(identity.phone)
          : undefined;
    if (row && (row.tags.length || row.allergies)) out.set(id, { tags: row.tags, allergies: row.allergies });
  }
  return out;
}
