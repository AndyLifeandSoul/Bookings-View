"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle, Send, X } from "lucide-react";

interface ChatMessage {
  id: string;
  fromHq: boolean;
  author: string;
  body: string;
  at: string;
}

/**
 * Live chat, bottom right. Only shown while chat is open (HQ online, Monday
 * to Friday 10:30 to 15:30), or while this login has a chat going, so the
 * replies can still be read. Anything else goes through the guide first.
 */
export function ChatWidget({ initiallyOpen, hasChat }: { initiallyOpen: boolean; hasChat: boolean }) {
  const pathname = usePathname();
  const [available, setAvailable] = useState(initiallyOpen);
  const [expanded, setExpanded] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasThread, setHasThread] = useState(hasChat);
  const [unread, setUnread] = useState(0);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const seen = useRef(0);
  const list = useRef<HTMLOListElement>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/support/chat", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = (await res.json()) as { open: boolean; chat: { messages: ChatMessage[] } | null };
    setAvailable(data.open);
    setHasThread(!!data.chat);
    const msgs = data.chat?.messages ?? [];
    setMessages(msgs);
    const fromHq = msgs.filter((m) => m.fromHq).length;
    if (!expanded && fromHq > seen.current) setUnread(fromHq - seen.current);
    if (expanded) seen.current = fromHq;
  }, [expanded]);

  // Every few seconds while the panel is open; once a minute otherwise, to notice chat opening or a reply.
  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(() => document.visibilityState === "visible" && load(), expanded ? 4000 : 60000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [expanded, load]);

  // The guide's "Chat with us" opens this.
  const openPanel = useCallback(() => {
    setExpanded(true);
    setUnread(0);
  }, []);

  useEffect(() => {
    const open = () => openPanel();
    window.addEventListener("bmi:open-chat", open);
    return () => window.removeEventListener("bmi:open-chat", open);
  }, [openPanel]);

  useEffect(() => {
    if (!expanded) return;
    seen.current = messages.filter((m) => m.fromHq).length;
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [expanded, messages]);

  if (!available && !hasThread) return null;

  async function send() {
    if (!draft.trim()) return;
    setSending(true);
    setError(null);
    const res = await fetch("/api/support/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: draft, page: messages.length ? null : pathname }) }).catch(() => null);
    setSending(false);
    if (!res?.ok) {
      const j = res ? ((await res.json().catch(() => ({}))) as { error?: string }) : {};
      setError(j.error ?? "That didn't send. Try again.");
      return;
    }
    setDraft("");
    load();
  }

  const time = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

  return (
    <div data-no-shot className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-3 print:hidden">
      {expanded && (
        <div className="flex h-[min(32rem,calc(100dvh-7rem))] w-[min(23rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white [box-shadow:var(--shadow-lg)]">
          <div className="flex items-center justify-between gap-3 bg-zinc-900 px-4 py-3 text-white">
            <div>
              <p className="text-sm font-semibold">Book Me In support</p>
              <p className="flex items-center gap-1.5 text-xs text-zinc-300">
                <span className={`h-2 w-2 rounded-full ${available ? "bg-emerald-400" : "bg-zinc-500"}`} />
                {available ? "Online, usually replies in a few minutes" : "Offline now. We'll reply by email."}
              </p>
            </div>
            <button type="button" onClick={() => setExpanded(false)} aria-label="Close chat" className="rounded-md p-1 text-zinc-300 hover:bg-white/10 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
          <ol ref={list} className="flex flex-1 flex-col gap-3 overflow-y-auto bg-zinc-50 px-3 py-4">
            {messages.length === 0 && <li className="px-2 text-center text-sm text-zinc-500">Ask us anything. Tell us which venue and booking if it&apos;s about one.</li>}
            {messages.map((m) => (
              <li key={m.id} className={`flex flex-col ${m.fromHq ? "items-start" : "items-end"}`}>
                <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${m.fromHq ? "border border-zinc-200 bg-white text-zinc-800" : "bg-[var(--accent)] text-white"}`}>{m.body}</div>
                <span className="mt-0.5 px-1 text-[11px] text-zinc-400">
                  {m.fromHq ? m.author : "You"} · {time(m.at)}
                </span>
              </li>
            ))}
          </ol>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
            className="flex flex-col gap-1.5 border-t border-zinc-200 p-3"
          >
            {error && <p className="text-xs text-[var(--danger)]">{error}</p>}
            <div className="flex gap-2">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={available || hasThread ? "Message" : "Chat is closed"}
                disabled={!available && !hasThread}
                className="min-w-0 flex-1 rounded-md border border-zinc-300 px-3 py-2 text-sm"
              />
              <button type="submit" disabled={sending || !draft.trim()} aria-label="Send" className="rounded-md bg-[var(--accent)] px-3 text-white disabled:opacity-50">
                <Send className="h-4 w-4" />
              </button>
            </div>
          </form>
        </div>
      )}
      <button
        type="button"
        onClick={() => (expanded ? setExpanded(false) : openPanel())}
        className="relative flex items-center gap-2 rounded-full bg-zinc-900 py-2.5 pl-3.5 pr-4 text-sm font-semibold text-white [box-shadow:var(--shadow-lg)] hover:bg-zinc-800"
      >
        <MessageCircle className="h-4 w-4" />
        {expanded ? "Close" : "Chat with us"}
        {available && <span className="h-2 w-2 rounded-full bg-emerald-400" />}
        {unread > 0 && !expanded && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs">{unread}</span>}
      </button>
    </div>
  );
}
