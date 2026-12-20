import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { requireHqSession } from "@/lib/hq/require-hq";
import { replyByLabel, topicLabel, URGENCIES } from "@/lib/support/hours";
import { Conversation } from "@/components/support/conversation";
import { MessageForm } from "@/components/support/message-form";
import { AutoRefresh } from "@/components/auto-refresh";
import { hqReply, setThreadStatus } from "../../support-actions";

export const dynamic = "force-dynamic";

/** One conversation, from HQ's side: reply, and say whether it's waiting on the venue or resolved. */
export default async function HqThread({ params }: { params: Promise<{ id: string }> }) {
  await requireHqSession();
  const { id } = await params;
  const thread = await asSystem("hq", async () => {
    const now = new Date();
    await prisma.hqSetting.upsert({ where: { id: "hq" }, update: { hqSeenAt: now }, create: { id: "hq", hqSeenAt: now } });
    const t = await prisma.supportThread.findUnique({
      where: { id },
      include: {
        messages: { orderBy: { createdAt: "asc" }, select: { id: true, fromHq: true, authorName: true, body: true, imageType: true, createdAt: true } },
        company: { select: { id: true, name: true } },
      },
    });
    if (t) await prisma.supportThread.update({ where: { id }, data: { hqReadAt: now } });
    const venue = t?.venueId ? await prisma.venue.findUnique({ where: { id: t.venueId }, select: { name: true } }) : null;
    return t ? { ...t, venueName: venue?.name ?? null } : null;
  });
  if (!thread) notFound();
  const live = thread.kind === "CHAT" && thread.status !== "RESOLVED";
  const statusButton = (status: string, label: string) => (
    <form action={setThreadStatus}>
      <input type="hidden" name="threadId" value={thread.id} />
      <input type="hidden" name="status" value={status} />
      <button type="submit" disabled={thread.status === status} className="rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 disabled:border-[var(--accent)] disabled:bg-[var(--accent-soft)] disabled:text-[var(--accent-soft-text)]">
        {label}
      </button>
    </form>
  );

  return (
    <div className="flex flex-col gap-5">
      {live && <AutoRefresh seconds={5} />}
      <div>
        <Link href="/hq/support" className="text-sm text-zinc-500 hover:text-zinc-800">
          Support
        </Link>
        <h1 className="mt-1 text-xl font-semibold tracking-tight text-zinc-900">{thread.subject}</h1>
        <p className="mt-1 text-sm text-zinc-500">
          <Link href={`/hq/companies/${thread.company.id}?tab=notes`} className="font-medium text-zinc-700 hover:underline">
            {thread.company.name}
          </Link>
          {thread.venueName && ` · ${thread.venueName}`} · {thread.requesterName} ({thread.requesterEmail}) · {thread.kind === "CHAT" ? "Live chat" : topicLabel(thread.topic)}
        </p>
        {thread.urgency && (
          <p className={`mt-1 text-sm font-medium ${thread.urgency === "TRADING" ? "text-red-700" : "text-amber-700"}`}>
            {URGENCIES.find((u) => u.key === thread.urgency)?.label}
            {thread.replyBy && thread.status === "OPEN" && `. We said we'd reply by ${replyByLabel(thread.replyBy, new Date())}.`}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {statusButton("OPEN", "Open")}
          {statusButton("WAITING", "Waiting on venue")}
          {statusButton("RESOLVED", "Resolved")}
        </div>
      </div>
      <Conversation messages={thread.messages} mine="hq" />
      <MessageForm
        action={hqReply}
        hidden={{ threadId: thread.id }}
        placeholder={`Reply to ${thread.requesterName.split(" ")[0]}`}
        submit="Send reply"
        extra={
          <select name="status" defaultValue={thread.kind === "CHAT" ? "OPEN" : "WAITING"} className="rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-xs">
            <option value="OPEN">Keep open</option>
            <option value="WAITING">Then waiting on venue</option>
            <option value="RESOLVED">Then resolved</option>
          </select>
        }
      />
    </div>
  );
}
