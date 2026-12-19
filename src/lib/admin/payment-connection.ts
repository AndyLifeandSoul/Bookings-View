import { prisma } from "@/lib/db/client";

/**
 * How a venue's card payments are set up:
 * - connected: an owner connected their own account from Settings, Payments.
 * - managed: set up for them by Book Me In (keys held as variables on the
 *   guest site), shown by the account having taken payments.
 * - none: nothing that can take a payment yet.
 */
export type PaymentConnection = { kind: "connected"; live: boolean } | { kind: "managed" } | { kind: "none" };

export async function paymentConnection(venueId: string): Promise<PaymentConnection> {
  const venue = await prisma.venue.findUnique({
    where: { id: venueId },
    select: { paymentAccount: { select: { id: true, connectedAt: true, providerEnv: true } } },
  });
  const account = venue?.paymentAccount;
  if (!account) return { kind: "none" };
  if (account.connectedAt) return { kind: "connected", live: account.providerEnv === "live" };
  const paid = await prisma.payment.findFirst({ where: { paymentAccountId: account.id }, select: { id: true } });
  return paid ? { kind: "managed" } : { kind: "none" };
}
