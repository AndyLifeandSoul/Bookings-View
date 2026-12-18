import { prisma } from "@/lib/db/client";
import { withCompany } from "@/lib/db/company-context";
import { birthdayKey, emailKey, guestUpdate, phoneKey, pickGuest, type GuestDetails } from "./match";

/**
 * Links a booking to its guest record (Customer), using the rule in
 * match.ts: finds the guest by email or phone within the same company,
 * updates the one detail that changed (and fills any blanks, such as a
 * birthday given for the first time), or creates a new guest record.
 *
 * Called straight after a booking is made, and by the nightly job for
 * anything that wasn't linked then. Never throws: a booking must never
 * fail because of this, and the nightly job picks up anything missed.
 * Returns the guest record id, or null when there is nothing to link on
 * (a walk-in, or no email and no phone).
 *
 * The same file lives in both repos (lifeandsoul-bookings and
 * Bookings-View); keep them identical.
 */
export async function linkBookingToGuest(bookingId: string): Promise<string | null> {
  try {
    return await linkOnce(bookingId);
  } catch (err) {
    // Two bookings for the same new guest at the same moment can both try
    // to create their record; the loser hits the unique email and simply
    // tries again, finding the record the other one made.
    if ((err as { code?: string })?.code === "P2002") {
      try {
        return await linkOnce(bookingId);
      } catch (again) {
        console.warn(`[guest-link] failed booking=${bookingId}`, (again as Error)?.message);
        return null;
      }
    }
    console.warn(`[guest-link] failed booking=${bookingId}`, (err as Error)?.message);
    return null;
  }
}

const bookingSelect = {
  id: true,
  companyId: true,
  customerId: true,
  isWalkIn: true,
  customerName: true,
  customerEmail: true,
  customerPhone: true,
  customerDateOfBirth: true,
  marketingOptIn: true,
  source: true,
  date: true,
  createdAt: true,
} as const;

async function linkOnce(bookingId: string): Promise<string | null> {
  const booking = await prisma.booking.findUnique({ where: { id: bookingId }, select: bookingSelect });
  if (!booking) return null;
  if (booking.customerId) return booking.customerId;
  if (booking.isWalkIn) return null;

  const email = emailKey(booking.customerEmail);
  const pKey = phoneKey(booking.customerPhone);
  if (!email && !pKey) return null;

  return withCompany(booking.companyId, async () => {
    const details: GuestDetails = {
      name: booking.customerName,
      email,
      phone: booking.customerPhone,
      birthday: birthdayKey(booking.customerDateOfBirth),
    };

    const candidates = (
      await prisma.customer.findMany({
        where: {
          companyId: booking.companyId,
          OR: [...(email ? [{ email }] : []), ...(pKey ? [{ phoneKey: pKey }] : [])],
        },
        select: { id: true, name: true, email: true, phone: true, dateOfBirth: true, lastBookingDate: true },
      })
    ).map((c) => ({ ...c, birthday: birthdayKey(c.dateOfBirth) }));

    const found = pickGuest(candidates, details);

    if (found) {
      const { record, result } = found;
      // Only the guest's newest booking may change a detail they already
      // have; an older one linked late can only fill blanks.
      const newer = await prisma.booking.count({
        where: { companyId: booking.companyId, customerId: record.id, createdAt: { gt: booking.createdAt } },
      });
      const isNewest = newer === 0;
      const upd = guestUpdate(record, details, result, isNewest);

      // Email is unique among a company's guest records, so if the new one already
      // belongs to someone else, keep the old one rather than fail.
      if (upd.email) {
        const taken = await prisma.customer.findFirst({ where: { companyId: booking.companyId, email: upd.email, NOT: { id: record.id } }, select: { id: true } });
        if (taken) delete upd.email;
      }

      await prisma.$transaction([
        prisma.customer.update({
          where: { id: record.id },
          data: {
            ...(upd.name ? { name: upd.name } : {}),
            ...(upd.email ? { email: upd.email } : {}),
            ...(upd.phone ? { phone: upd.phone, phoneKey: phoneKey(upd.phone) } : {}),
            ...(upd.birthday ? { dateOfBirth: new Date(`${upd.birthday}T00:00:00Z`) } : {}),
            // Only the guest's own tick box can withdraw consent: staff and
            // imported bookings don't ask, so they can only ever add it.
            ...(isNewest && (booking.source === "WIDGET" || booking.marketingOptIn) ? { marketingOptIn: booking.marketingOptIn } : {}),
            ...(booking.date > record.lastBookingDate ? { lastBookingDate: booking.date } : {}),
          },
        }),
        prisma.booking.update({ where: { id: booking.id }, data: { customerId: record.id } }),
      ]);
      return record.id;
    }

    // A new guest. If their email is already on another guest's record (a
    // partner booking from a shared inbox, say), this record goes without
    // it; the booking itself still has it.
    const emailTaken = email ? await prisma.customer.findFirst({ where: { companyId: booking.companyId, email }, select: { id: true } }) : null;
    const created = await prisma.customer.create({
      data: {
        companyId: booking.companyId,
        name: booking.customerName.trim().replace(/\s+/g, " "),
        email: emailTaken ? null : email,
        phone: booking.customerPhone?.trim() || null,
        phoneKey: pKey,
        dateOfBirth: booking.customerDateOfBirth,
        marketingOptIn: booking.marketingOptIn,
        lastBookingDate: booking.date,
      },
      select: { id: true },
    });
    await prisma.booking.update({ where: { id: booking.id }, data: { customerId: created.id } });
    return created.id;
  });
}

/**
 * Nightly: links every booking that isn't linked yet, oldest first, so a
 * guest's details end up as they gave them most recently. Bookings with no
 * email and no phone (and walk-ins) are skipped, there's nothing to match
 * them on. Returns how many were linked.
 */
export async function linkUnlinkedBookings(max = 20000): Promise<number> {
  await fillPhoneKeys();
  let linked = 0;
  let cursor: { createdAt: Date; id: string } | null = null;
  while (linked < max) {
    const batch: { id: string; createdAt: Date }[] = await prisma.booking.findMany({
      where: {
        customerId: null,
        isWalkIn: false,
        AND: [
          { OR: [{ customerEmail: { not: null } }, { customerPhone: { not: null } }] },
          // Walks forward past bookings that couldn't be linked, so they
          // aren't fetched again in the same run.
          ...(cursor ? [{ OR: [{ createdAt: { gt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { gt: cursor.id } }] }] : []),
        ],
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: 200,
      select: { id: true, createdAt: true },
    });
    if (batch.length === 0) break;
    for (const b of batch) {
      if (await linkBookingToGuest(b.id)) linked += 1;
    }
    const last = batch[batch.length - 1];
    cursor = { createdAt: last.createdAt, id: last.id };
  }
  return linked;
}

/** Guest records saved before phoneKey existed get it filled in. */
async function fillPhoneKeys(): Promise<void> {
  const rows = await prisma.customer.findMany({ where: { phone: { not: null }, phoneKey: null }, select: { id: true, phone: true } });
  for (const r of rows) {
    const key = phoneKey(r.phone);
    if (key) await prisma.customer.update({ where: { id: r.id }, data: { phoneKey: key } });
  }
}
