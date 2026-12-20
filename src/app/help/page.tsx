import Link from "next/link";
import { HELP_ARTICLES, HELP_GROUPS, helpArticle } from "@/lib/help/articles";
import { WHATS_NEW } from "@/lib/help/whats-new";
import { mostRead } from "@/lib/help/stats";
import { Card } from "@/components/ui/card";
import { HelpSearch } from "./help-search";

export const metadata = { title: "Help · Book Me In" };
export const dynamic = "force-dynamic";

const shortDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** Help opens on the guide: search, the sections, most read and what's new. Contacting us comes from an article that didn't help. */
export default async function HelpHome() {
  const items = HELP_ARTICLES.map((a) => ({ slug: a.slug, title: a.title, summary: a.summary, text: a.sections.map((s) => `${s.heading} ${s.body.join(" ")} ${s.example ?? ""}`).join(" ") }));
  const popular = await mostRead(
    HELP_ARTICLES.map((a) => a.slug),
    ["getting-started", "taking-bookings", "booking-types", "booking-rules", "booking-details"],
  );
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-5">
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">Help</h1>
        <HelpSearch items={items} large />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
        {HELP_GROUPS.map((g) => {
          const n = HELP_ARTICLES.filter((a) => a.group === g.name).length;
          return (
            <Link key={g.slug} href={`/help/g/${g.slug}`}>
              <Card interactive className="flex h-full flex-col gap-1">
                <span className="text-base font-semibold text-zinc-900">{g.name}</span>
                <span className="text-sm text-zinc-500">{g.blurb}</span>
                <span className="mt-auto pt-3 text-xs text-zinc-400">
                  {n} {n === 1 ? "article" : "articles"}
                </span>
              </Card>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card padded={false}>
          <h2 className="border-b border-zinc-100 px-5 py-3.5 text-sm font-semibold text-zinc-900">Most read</h2>
          <ul className="divide-y divide-zinc-100">
            {popular.map((slug) => {
              const a = helpArticle(slug);
              return a ? (
                <li key={slug} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                  <Link href={`/help/${slug}`} className="font-medium text-[var(--accent)] hover:underline">
                    {a.title}
                  </Link>
                  <span className="text-zinc-500">{a.group}</span>
                </li>
              ) : null;
            })}
          </ul>
        </Card>
        <Card padded={false}>
          <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-zinc-900">What&apos;s new</h2>
            <Link href="/help/whats-new" className="text-sm text-[var(--accent)] hover:underline">
              All updates
            </Link>
          </div>
          <ul className="divide-y divide-zinc-100">
            {WHATS_NEW.slice(0, 4).map((w) => (
              <li key={w.title} className="flex gap-6 px-5 py-3 text-sm">
                <span className="w-14 shrink-0 text-zinc-500">{shortDate(w.date)}</span>
                {w.slug ? (
                  <Link href={`/help/${w.slug}`} className="text-zinc-800 hover:text-[var(--accent)] hover:underline">
                    {w.title}
                  </Link>
                ) : (
                  <span className="text-zinc-800">{w.title}</span>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
