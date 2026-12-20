import Link from "next/link";
import { BookOpen, MessageCircle, Send } from "lucide-react";
import { getCurrentStaffSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { activeVenuesFor } from "@/lib/staff/venue-access";
import { chatAvailable, SUPPORT_HOURS_TEXT, STATUS_LABEL, TOPICS } from "@/lib/support/hours";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { sendSupportRequest, startChat } from "./actions";

export const dynamic = "force-dynamic";

const input = "rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm";
const dateTime = (d: Date) => d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

/**
 * Help and support: the guide, live chat with Book Me In when it's open,
 * and the contact form. Requests and chats land in HQ's Support inbox.
 */
export default async function SupportPage({ searchParams }: { searchParams: Promise<{ topic?: string; venue?: string; subject?: string }> }) {
  const session = (await getCurrentStaffSession())!;
  const q = await searchParams;
  const [venues, settings, threads] = await Promise.all([
    activeVenuesFor(session),
    asSystem("support", () => prisma.hqSetting.findUnique({ where: { id: "hq" }, select: { chatOnline: true } })),
    prisma.supportThread.findMany({
      where: { companyId: session.companyId, ...(session.role === "STAFF" ? { staffUserId: session.staffUserId } : {}) },
      orderBy: { lastMessageAt: "desc" },
      take: 20,
      select: { id: true, subject: true, status: true, kind: true, requesterName: true, lastMessageAt: true, staffReadAt: true },
    }),
  ]);
  const chatOpen = chatAvailable(settings?.chatOnline ?? false, new Date());
  const topic = TOPICS.some((t) => t.key === q.topic) ? q.topic : "QUESTION";
  const venueDefault = q.venue ?? session.venueSlug ?? venues[0]?.slug ?? "";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Help and support</h1>
        <p className="mt-1 text-sm text-zinc-500">{SUPPORT_HOURS_TEXT}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Link href="/help" className="group">
          <Card interactive className="flex h-full items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-soft-text)]">
              <BookOpen className="h-4.5 w-4.5" strokeWidth={2} />
            </span>
            <span>
              <span className="block text-sm font-semibold text-zinc-900">The guide</span>
              <span className="block text-sm text-zinc-500">How every part of Book Me In works, with pictures. Most answers are here.</span>
            </span>
          </Card>
        </Link>

        <Card className="flex flex-col gap-3">
          <div className="flex items-start gap-3">
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${chatOpen ? "bg-emerald-50 text-emerald-700" : "bg-zinc-100 text-zinc-400"}`}>
              <MessageCircle className="h-4.5 w-4.5" strokeWidth={2} />
            </span>
            <span>
              <span className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                Chat with us
                <span className={`h-2 w-2 rounded-full ${chatOpen ? "bg-emerald-500" : "bg-zinc-300"}`} />
                <span className="text-xs font-normal text-zinc-500">{chatOpen ? "Online now" : "Offline"}</span>
              </span>
              <span className="block text-sm text-zinc-500">
                {chatOpen ? "Ask anything and we'll answer here, usually within a few minutes." : "Chat is open Monday to Friday, 10:30am to 3:30pm. Send a request below and we'll email you back."}
              </span>
            </span>
          </div>
          {chatOpen && (
            <ActionForm action={startChat} className="flex flex-col gap-2">
              <input type="hidden" name="venue" value={venueDefault} />
              <textarea name="message" rows={2} required placeholder="What can we help with?" className={input} />
              <div>
                <SubmitButton label="Start chat" pendingLabel="Starting..." className={buttonStyles("primary", "sm")} />
              </div>
            </ActionForm>
          )}
        </Card>
      </div>

      <Card className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-soft-text)]">
            <Send className="h-4.5 w-4.5" strokeWidth={2} />
          </span>
          <span>
            <span className="block text-sm font-semibold text-zinc-900">Send us a request</span>
            <span className="block text-sm text-zinc-500">A problem, a question, a change you&apos;d like, or billing. We reply by email and here, 7 days a week, 8am to 5pm.</span>
          </span>
        </div>
        <ActionForm action={sendSupportRequest} encType="multipart/form-data" className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-zinc-800">What&apos;s it about?</span>
              <select name="topic" defaultValue={topic} className={input}>
                {TOPICS.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            {venues.length > 1 && (
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-zinc-800">Venue</span>
                <select name="venue" defaultValue={venueDefault} className={input}>
                  <option value="">All venues</option>
                  {venues.map((v) => (
                    <option key={v.id} value={v.slug}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {venues.length <= 1 && <input type="hidden" name="venue" value={venueDefault} />}
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-zinc-800">Subject</span>
            <input name="subject" required maxLength={140} defaultValue={q.subject ?? ""} className={input} />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-zinc-800">Tell us more</span>
            <textarea name="message" rows={5} required placeholder="What happened, what you expected, and which booking or page if it's about one." className={input} />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-zinc-800">Screenshot (optional)</span>
            <input type="file" name="screenshot" accept="image/png,image/jpeg,image/webp" className="text-sm" />
          </label>
          <div>
            <SubmitButton label="Send request" pendingLabel="Sending..." className={buttonStyles("primary", "md")} />
          </div>
        </ActionForm>
      </Card>

      {threads.length > 0 && (
        <section>
          <h2 className="text-sm font-semibold text-zinc-900">{session.role === "STAFF" ? "Your conversations" : "Your team's conversations"}</h2>
          <Card padded={false} className="mt-2 divide-y divide-zinc-100">
            {threads.map((t) => (
              <Link key={t.id} href={`/support/${t.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-50">
                <span className="min-w-0">
                  <span className={`block truncate text-sm ${!t.staffReadAt || t.staffReadAt < t.lastMessageAt ? "font-semibold text-zinc-900" : "text-zinc-700"}`}>{t.subject}</span>
                  <span className="block text-xs text-zinc-500">
                    {t.kind === "CHAT" ? "Chat" : "Request"} · {t.requesterName} · {dateTime(t.lastMessageAt)}
                  </span>
                </span>
                <Badge variant={t.status === "RESOLVED" ? "neutral" : t.status === "WAITING" ? "warning" : "accent"}>{STATUS_LABEL[t.status] ?? t.status}</Badge>
              </Link>
            ))}
          </Card>
        </section>
      )}
    </div>
  );
}
