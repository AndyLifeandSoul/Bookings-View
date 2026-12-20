"use client";

import Link from "next/link";
import { useState } from "react";

/** "Did this solve it?" A no opens the ways to reach us: chat when it's open, otherwise a request. */
export function DidThisHelp({ slug, title, chatOpen }: { slug: string; title: string; chatOpen: boolean }) {
  const [answer, setAnswer] = useState<"yes" | "no" | null>(null);
  const pick = (yes: boolean) => {
    setAnswer(yes ? "yes" : "no");
    // Counted in the background; if it can't be (signed out, HQ viewing as a venue), nothing changes on screen.
    fetch("/api/help/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, helpful: yes }) }).catch(() => {});
  };
  return (
    <div className="flex flex-col gap-3 px-5 py-4">
      {answer === null && (
        <div className="flex gap-2">
          <button type="button" onClick={() => pick(true)} className="rounded-md border border-zinc-300 bg-white px-4 py-1.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50">
            Yes
          </button>
          <button type="button" onClick={() => pick(false)} className="rounded-md border border-zinc-300 bg-white px-4 py-1.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50">
            No
          </button>
        </div>
      )}
      {answer === "yes" && <p className="text-sm text-emerald-800">Thanks, glad it helped.</p>}
      {answer === "no" && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-zinc-600">Sorry about that. Tell us what you&apos;re stuck on and we&apos;ll sort it.</p>
          {chatOpen && (
            <button type="button" onClick={() => window.dispatchEvent(new Event("bmi:open-chat"))} className="rounded-md bg-zinc-900 px-3 py-2 text-sm font-semibold text-white hover:bg-zinc-800">
              Chat with us now
            </button>
          )}
          <Link
            href={`/support?article=${slug}&subject=${encodeURIComponent(`About "${title}"`)}`}
            className={`rounded-md px-3 py-2 text-center text-sm font-semibold ${chatOpen ? "border border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50" : "bg-zinc-900 text-white hover:bg-zinc-800"}`}
          >
            Send us a request
          </Link>
        </div>
      )}
    </div>
  );
}
