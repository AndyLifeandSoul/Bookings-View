import Link from "next/link";
import { HELP_GROUPS, articleText, helpArticle } from "@/lib/help/articles";
import { articlesForLogin } from "@/lib/help/for-login";
import { mostRead } from "@/lib/help/stats";
import { Card } from "@/components/ui/card";
import { HelpSearch } from "./help-search";

export const metadata = { title: "Help · Book Me In" };
export const dynamic = "force-dynamic";

/** Help opens on the guide: search, the sections and the most read articles. Contacting us comes from an article that didn't help. */
export default async function HelpHome() {
  const articles = await articlesForLogin();
  // A business without tables gets the shorter section descriptions.
  const plain = !articles.some((x) => x.slug === "tables");
  const items = articles.map((a) => ({ slug: a.slug, title: a.title, summary: a.summary, text: articleText(a) }));
  const popular = await mostRead(
    articles.map((a) => a.slug),
    ["getting-started", "taking-bookings", "booking-types", "booking-rules", "booking-details", "diary"],
    6,
  );
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-5">
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">Help</h1>
        <HelpSearch items={items} large />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
        {HELP_GROUPS.map((g) => {
          const n = articles.filter((a) => a.group === g.name).length;
          return (
            <Link key={g.slug} href={`/help/g/${g.slug}`}>
              <Card interactive className="flex h-full flex-col gap-1">
                <span className="text-base font-semibold text-zinc-900">{g.name}</span>
                <span className="text-sm text-zinc-500">{plain ? (g.plainBlurb ?? g.blurb) : g.blurb}</span>
                <span className="mt-auto pt-3 text-xs text-zinc-400">
                  {n} {n === 1 ? "article" : "articles"}
                </span>
              </Card>
            </Link>
          );
        })}
      </div>

      <Card padded={false}>
        <h2 className="border-b border-zinc-100 px-5 py-3.5 text-sm font-semibold text-zinc-900">Most read</h2>
        <ul className="grid divide-y divide-zinc-100 lg:grid-cols-2 lg:divide-y-0">
          {popular.map((slug) => {
            const a = helpArticle(slug);
            return a ? (
              <li key={slug} className="flex items-center justify-between gap-3 border-zinc-100 px-5 py-3 text-sm lg:border-b">
                <Link href={`/help/${slug}`} className="font-medium text-[var(--accent)] hover:underline">
                  {a.title}
                </Link>
                <span className="text-zinc-500">{a.group}</span>
              </li>
            ) : null;
          })}
        </ul>
      </Card>
    </div>
  );
}
