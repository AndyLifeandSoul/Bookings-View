"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";

/** Filters the guide as you type, across titles, summaries and text. */
export function HelpSearch({ items }: { items: { slug: string; title: string; summary: string; text: string }[] }) {
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
    if (!words.length) return [];
    return items.filter((i) => words.every((w) => `${i.title} ${i.summary} ${i.text}`.toLowerCase().includes(w))).slice(0, 8);
  }, [q, items]);
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" strokeWidth={2} />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search the guide, like deposit, Christmas hours or walk-in"
        className="w-full rounded-lg border border-zinc-300 bg-white py-2 pl-9 pr-3 text-sm"
      />
      {q.trim().length > 1 && (
        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-zinc-200 bg-white [box-shadow:var(--shadow-lg)]">
          {hits.length === 0 ? (
            <p className="px-4 py-3 text-sm text-zinc-500">
              Nothing found.{" "}
              <Link href="/support" className="text-[var(--accent)] underline">
                Ask us instead
              </Link>
              .
            </p>
          ) : (
            hits.map((h) => (
              <Link key={h.slug} href={`/help/${h.slug}`} className="block px-4 py-2.5 hover:bg-zinc-50">
                <span className="block text-sm font-medium text-zinc-900">{h.title}</span>
                <span className="block text-xs text-zinc-500">{h.summary}</span>
              </Link>
            ))
          )}
        </div>
      )}
    </div>
  );
}
