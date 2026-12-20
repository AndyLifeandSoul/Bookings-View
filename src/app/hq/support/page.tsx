import Link from "next/link";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { requireHqSession } from "@/lib/hq/require-hq";
import { chatAvailable, replyByLabel, topicLabel } from "@/lib/support/hours";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AutoRefresh } from "@/components/auto-refresh";
import { ChatSwitch } from "../chat-switch";

export const dynamic = "force-dynamic";

const FILTERS = [
  ["open", "Open"],
  ["waiting", "Waiting on venue"],
  ["resolved", "Resolved"],
] as const;
const dateTime = (d: Date) => d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

/** Every chat and request from venues. Having this open counts as watching, so chat messages aren't emailed. */
export default async function HqSupport({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireHqSession();
  const { show = "open" } = await searchParams;
  const status = show === "waiting" ? "WAITING" : show === "resolved" ? "RESOLVED" : "OPEN";
  const [threads, settings] = await asSystem("hq", async () => {
    const s = await prisma.hqSetting.upsert({ where: { id: "hq" }, update: { hqSeenAt: new Date() }, create: { id: "hq", hqSeenAt: new Date() } });
    const t = await prisma.supportThread.findMany({
      where: { status },
      orderBy: { lastMessageAt: "desc" },
      take: 100,
      select: { id: true, subject: true, kind: true, topic: true, urgency: true, replyBy: true, requesterName: true, lastMessageAt: true, hqReadAt: true, company: { select: { name: true } } },
    });
    return [t, s] as const;
  });
  const open = chatAvailable(settings.chatOnline, new Date());

  return (
    <div className="flex flex-col gap-6">
      <AutoRefresh seconds={15} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Support</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {settings.chatOnline && !open ? "You're online, but it's outside chat hours, so venues see chat as closed." : "Chats and requests from every venue."}
          </p>
        </div>
        <ChatSwitch online={settings.chatOnline} />
      </div>
      <nav className="flex gap-1 border-b border-zinc-200">
        {FILTERS.map(([k, label]) => (
          <Link key={k} href={`/hq/support?show=${k}`} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${k === show ? "border-[var(--accent)] text-zinc-900" : "border-transparent text-zinc-500 hover:text-zinc-800"}`}>
            {label}
          </Link>
        ))}
      </nav>
      <Card padded={false} className="divide-y divide-zinc-100">
        {threads.length === 0 ? (
          <p className="px-4 py-3 text-sm text-zinc-500">Nothing here.</p>
        ) : (
          threads.map((t) => {
            const unread = !t.hqReadAt || t.hqReadAt < t.lastMessageAt;
            return (
              <Link key={t.id} href={`/hq/support/${t.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-50">
                <span className="min-w-0">
                  <span className={`block truncate text-sm ${unread ? "font-semibold text-zinc-900" : "text-zinc-700"}`}>
                    {unread && <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[var(--accent)]" />}
                    {t.subject}
                  </span>
                  <span className="block text-xs text-zinc-500">
                    {t.company.name} · {t.requesterName} · {t.kind === "CHAT" ? "Chat" : topicLabel(t.topic)}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2 text-xs text-zinc-400">
                  {t.kind === "CHAT" && <Badge variant="info">Chat</Badge>}
                  {t.urgency === "TRADING" && <Badge variant="danger">Stopping trading</Badge>}
                  {t.replyBy && status === "OPEN" && <span className={t.replyBy < new Date() ? "text-red-700" : ""}>reply by {replyByLabel(t.replyBy, new Date())}</span>}
                  {dateTime(t.lastMessageAt)}
                </span>
              </Link>
            );
          })
        )}
      </Card>
    </div>
  );
}
