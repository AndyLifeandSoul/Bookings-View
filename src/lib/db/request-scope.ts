import { headers } from "next/headers";
import { getCurrentStaffSession } from "@/lib/auth/session";
import type { CompanyScope } from "./company-context";

/**
 * Works out the company for a query from the request it belongs to: the
 * signed-in login's company. Requests with no login (the sign-in page, the
 * public logo images, scheduled jobs) have none, and are listed by the
 * observe stage in lib/db/client.ts so each can be given one on purpose.
 */
type Resolved = { scope: CompanyScope | null; where: string };

/** One lookup per request, not per query (route handlers and actions don't get React's per-request cache). */
const perRequest = new WeakMap<object, Promise<Resolved>>();

export async function resolveRequestScope(): Promise<Resolved> {
  let h: Awaited<ReturnType<typeof headers>>;
  try {
    h = await headers();
  } catch {
    return { scope: null, where: "outside a request" };
  }
  let pending = perRequest.get(h);
  if (!pending) {
    pending = lookup(h.get("x-bmi-path") ?? "request");
    perRequest.set(h, pending);
  }
  return pending;
}

async function lookup(where: string): Promise<Resolved> {
  try {
    const session = await getCurrentStaffSession();
    if (session?.companyId) return { scope: { companyId: session.companyId }, where };
  } catch {
    // No session readable here.
  }
  return { scope: null, where };
}
