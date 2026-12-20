import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";

/** Records what an HQ login did, for HQ's activity page. Never fails the action it records. */
export async function hqLog(actorEmail: string, action: string, companyId?: string | null, detail?: string | null): Promise<void> {
  await asSystem("hq", () => prisma.hqEvent.create({ data: { actorEmail, action, companyId: companyId ?? null, detail: detail?.slice(0, 500) ?? null } })).catch((e) =>
    console.error("[hq] couldn't record activity", e),
  );
}
