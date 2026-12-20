import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentStaffSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/client";
import { threadForSession } from "@/lib/support/threads";
import { STATUS_LABEL, replyByLabel, topicLabel } from "@/lib/support/hours";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Conversation } from "@/components/support/conversation";
import { MessageForm } from "@/components/support/message-form";
import { AutoRefresh } from "@/components/auto-refresh";
import { sendSupportMessage } from "../actions";

export const dynamic = "force-dynamic";

/** One support conversation, from the venue's side. Live chats refresh themselves. */
export default async function SupportThreadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string }> }) {
  const session = (await getCurrentStaffSession())!;
  const { id } = await params;
  const { sent } = await searchParams;
  const thread = await threadForSession(session, id);
  if (!thread) notFound();
  // Seen by the venue: also tells HQ the venue is watching a live chat.
  if (!session.viewingAs) await prisma.supportThread.update({ where: { id: thread.id }, data: { staffReadAt: new Date() } });
  const live = thread.kind === "CHAT" && thread.status !== "RESOLVED";

  return (
    <div className="flex flex-col gap-5">
      {live && <AutoRefresh seconds={5} />}
      <div>
        <Link href="/support/requests" className="text-sm text-zinc-500 hover:text-zinc-800">
          Your requests
        </Link>
        <h1 className="mt-1 text-xl font-semibold tracking-tight text-zinc-900">{thread.subject}</h1>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-zinc-500">
          {thread.kind === "CHAT" ? "Live chat" : topicLabel(thread.topic)}
          <Badge variant={thread.status === "RESOLVED" ? "neutral" : thread.status === "WAITING" ? "warning" : "accent"}>{STATUS_LABEL[thread.status] ?? thread.status}</Badge>
        </p>
      </div>
      {sent && (
        <Card className="border-emerald-200 bg-emerald-50/60">
          <p className="text-sm text-emerald-900">
            Thanks, we&apos;ve got it.{thread.replyBy ? ` We'll reply by ${replyByLabel(thread.replyBy, new Date())}, ` : " We'll reply "}by email and here.
          </p>
        </Card>
      )}
      <Conversation messages={thread.messages} mine="venue" />
      {live && thread.messages.every((m) => !m.fromHq) && <p className="text-center text-sm text-zinc-500">We&apos;ve been told you&apos;re here. Someone will be with you shortly.</p>}
      <MessageForm action={sendSupportMessage} hidden={{ threadId: thread.id }} placeholder={thread.status === "RESOLVED" ? "Still need help? Reply to reopen this." : "Write a reply"} />
    </div>
  );
}
