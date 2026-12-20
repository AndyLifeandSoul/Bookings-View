import Link from "next/link";
import { LifeBuoy } from "lucide-react";
import { HELP_ARTICLES, HELP_GROUPS } from "@/lib/help/articles";
import { Card } from "@/components/ui/card";
import { HelpSearch } from "./help-search";

export const metadata = { title: "Guide · Book Me In" };

/** The guide's front page: search, and every article by section. */
export default function HelpHome() {
  const items = HELP_ARTICLES.map((a) => ({ slug: a.slug, title: a.title, summary: a.summary, text: a.sections.map((s) => `${s.heading} ${s.body.join(" ")} ${s.example ?? ""}`).join(" ") }));
  return (
    <div className="flex flex-col gap-8">
      <div className="rounded-2xl bg-gradient-to-br from-[var(--accent)] to-teal-800 px-6 py-8 text-white">
        <h1 className="text-2xl font-semibold tracking-tight">The Book Me In guide</h1>
        <p className="mt-1 text-sm text-white/80">How every part works, with pictures and examples.</p>
        <div className="mt-5 max-w-xl text-zinc-900">
          <HelpSearch items={items} />
        </div>
      </div>
      {HELP_GROUPS.map((g) => (
        <section key={g}>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-400">{g}</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {HELP_ARTICLES.filter((a) => a.group === g).map((a) => (
              <Link key={a.slug} href={`/help/${a.slug}`}>
                <Card interactive className="h-full">
                  <span className="block text-sm font-semibold text-zinc-900">{a.title}</span>
                  <span className="mt-0.5 block text-sm text-zinc-500">{a.summary}</span>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      ))}
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm text-zinc-600">Can&apos;t find it?</span>
        <Link href="/support" className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent)]">
          <LifeBuoy className="h-4 w-4" /> Chat with us or send a request
        </Link>
      </Card>
    </div>
  );
}
