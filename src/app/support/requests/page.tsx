import Link from "next/link";
import { getCurrentStaffSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/client";
import { replyByLabel } from "@/lib/support/hours";
import { Card } from "@/components/ui/card";

export const dynamic = "force-dynamic";

const opened = (d: Date, now: Date) =>
  d.toDateString() === now.toDateString()
    ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" })
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" });

/** Every chat and request this login (or, for managers, their team) has sent, with when to expect a reply. */
export default async function YourRequests() {
  const session = (await getCurrentStaffSession())!;
  const now = new Date();
  const threads = await prisma.supportThread.findMany({
    where: { companyId: session.companyId, ...(session.role === "STAFF" ? { staffUserId: session.staffUserId } : {}) },
    orderBy: { lastMessageAt: "desc" },
    take: 50,
    select: { id: true, subject: true, status: true, kind: true, requesterName: true, createdAt: true, lastMessageAt: true, staffReadAt: true, replyBy: true, messages: { orderBy: { createdAt: "desc" }, take: 1, select: { fromHq: true } } },
  });
  return (
    <div className="flex max-w-5xl flex-col gap-5">
      <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">Your requests</h1>
      <Card padded={false} className="overflow-hidden">
        {threads.length === 0 ? (
          <p className="px-5 py-4 text-sm text-zinc-500">Nothing yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-100 text-xs text-zinc-500">
              <tr>
                <th className="px-5 py-2.5 font-medium">Request</th>
                <th className="px-5 py-2.5 font-medium">Opened</th>
                <th className="px-5 py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {threads.map((t) => {
                const waitingOnUs = t.status === "OPEN" && !t.messages[0]?.fromHq;
                const status =
                  t.status === "RESOLVED"
                    ? { text: "Solved", cls: "text-emerald-700" }
                    : t.status === "WAITING" || t.messages[0]?.fromHq
                      ? { text: "We've replied", cls: "text-[var(--accent)]" }
                      : waitingOnUs && t.replyBy
                        ? { text: `Reply by ${replyByLabel(t.replyBy, now)}`, cls: "text-amber-700" }
                        : { text: "With us", cls: "text-amber-700" };
                const unread = !t.staffReadAt || t.staffReadAt < t.lastMessageAt;
                return (
                  <tr key={t.id} className="border-b border-zinc-50 last:border-0 hover:bg-zinc-50">
                    <td className="px-5 py-3">
                      <Link href={`/support/${t.id}`} className={`hover:underline ${unread ? "font-semibold text-zinc-900" : "text-zinc-800"}`}>
                        {t.subject}
                      </Link>
                      <span className="ml-2 text-xs text-zinc-400">
                        {t.kind === "CHAT" ? "Chat" : "Request"}
                        {session.role !== "STAFF" ? `, ${t.requesterName}` : ""}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-zinc-600">{opened(t.createdAt, now)}</td>
                    <td className={`px-5 py-3 ${status.cls}`}>{status.text}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
