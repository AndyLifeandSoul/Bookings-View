import fs from "node:fs";
import path from "node:path";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Lightbulb } from "lucide-react";
import { GUIDE_UPDATED, groupSlug, helpArticle, sectionId, whoCanDo } from "@/lib/help/articles";
import { recordHelpView } from "@/lib/help/stats";
import { chatIsOpen } from "@/lib/support/chat";
import { getCurrentStaffSession } from "@/lib/auth/session";
import { isHqEmail } from "@/lib/hq/is-hq-email";
import { buttonStyles } from "@/components/ui/button";
import { DidThisHelp } from "./did-this-help";

export const dynamic = "force-dynamic";

const hasImage = (name: string) => fs.existsSync(path.join(process.cwd(), "public", "help", `${name}.jpg`));
const longDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Bold the (1), (2) callout numbers so they match the numbered rings on the picture. */
function withCallouts(text: string): React.ReactNode[] {
  return text.split(/(\(\d\))/g).map((part, i) =>
    /^\(\d\)$/.test(part) ? (
      <span key={i} className="mx-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#1e2a4a] align-[1px] text-[11px] font-bold text-white">
        {part.slice(1, -1)}
      </span>
    ) : (
      part
    ),
  );
}

function Paragraphs({ lines }: { lines: string[] }) {
  const out: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) out.push(<ul key={`l${out.length}`} className="ml-5 list-disc space-y-1">{list.map((l) => <li key={l}>{withCallouts(l)}</li>)}</ul>);
    list = [];
  };
  for (const l of lines) {
    if (l.startsWith("- ")) list.push(l.slice(2));
    else {
      flush();
      out.push(<p key={`p${out.length}`}>{withCallouts(l)}</p>);
    }
  }
  flush();
  return <div className="flex flex-col gap-3 text-[15px] leading-relaxed text-zinc-700">{out}</div>;
}

const rail = "overflow-hidden rounded-2xl border border-zinc-200/80 bg-white [box-shadow:var(--shadow-sm)]";
const railHead = "border-b border-zinc-100 px-5 py-3.5 text-sm font-semibold text-zinc-900";

/** One guide article: steps with numbered pictures, and on the side what's on the page, who can do it, related reading and whether it helped. */
export default async function HelpArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = helpArticle(slug);
  if (!article) notFound();
  const session = await getCurrentStaffSession();
  const isVenue = !!session && !session.viewingAs && !isHqEmail(session.email);
  const [chatOpen] = await Promise.all([chatIsOpen(), isVenue ? recordHelpView(slug) : Promise.resolve()]);
  const related = (article.related ?? []).map((s) => helpArticle(s)).filter((a): a is NonNullable<typeof a> => !!a);

  return (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_18rem] 2xl:grid-cols-[minmax(0,1fr)_20rem]">
      <article className="flex min-w-0 max-w-5xl flex-col gap-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-zinc-500">
              <Link href="/help" className="underline">
                Help
              </Link>{" "}
              /{" "}
              <Link href={`/help/g/${groupSlug(article.group)}`} className="hover:underline">
                {article.group}
              </Link>
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-900">{article.title}</h1>
            <p className="mt-2 text-base text-zinc-500">{article.summary}</p>
          </div>
          <p className="text-xs text-zinc-400">Updated {longDate(article.updated ?? GUIDE_UPDATED)}</p>
        </div>

        {article.sections.map((s) => (
          <section key={s.heading} id={sectionId(s.heading)} className="flex scroll-mt-24 flex-col gap-4">
            <h2 className="text-lg font-semibold text-zinc-900">{s.heading}</h2>
            <Paragraphs lines={s.body} />
            {s.image && hasImage(s.image) && (
              <figure className="overflow-hidden rounded-xl border border-zinc-200 bg-white [box-shadow:var(--shadow-sm)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/help/${s.image}.jpg`} alt={s.caption ?? s.heading} className="w-full" loading="lazy" />
                {s.caption && <figcaption className="border-t border-zinc-100 px-4 py-2 text-xs text-zinc-500">{withCallouts(s.caption)}</figcaption>}
              </figure>
            )}
            {s.example && (
              <div className="flex gap-3 rounded-xl border border-[var(--accent)]/20 bg-[var(--accent-soft)]/50 px-4 py-3">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-soft-text)]" strokeWidth={2} />
                <p className="text-sm text-zinc-800">
                  <span className="font-semibold">Example. </span>
                  {s.example}
                </p>
              </div>
            )}
          </section>
        ))}

        {article.openHref && (
          <div>
            <Link href={article.openHref} className={buttonStyles("primary", "sm")}>
              {article.openLabel ?? "Open it"} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </article>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-[calc(var(--topbar-h,56px)+24px)]">
        {article.sections.length > 1 && (
          <div className={rail}>
            <h2 className={railHead}>On this page</h2>
            <ul className="flex flex-col gap-2 px-5 py-4 text-sm">
              {article.sections.map((s) => (
                <li key={s.heading}>
                  <a href={`#${sectionId(s.heading)}`} className="text-[var(--accent)] underline-offset-2 hover:underline">
                    {s.heading}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className={rail}>
          <h2 className={railHead}>Who can do this</h2>
          <ul className="divide-y divide-zinc-100 text-sm">
            {whoCanDo(article).map((r) => (
              <li key={r.role} className="flex justify-between px-5 py-2.5">
                <span className="text-zinc-700">{r.role}</span>
                <span className={r.can ? "text-zinc-900" : "text-zinc-400"}>{r.can ? "Yes" : "No"}</span>
              </li>
            ))}
          </ul>
        </div>
        {related.length > 0 && (
          <div className={rail}>
            <h2 className={railHead}>Related</h2>
            <ul className="flex flex-col gap-2 px-5 py-4 text-sm">
              {related.map((r) => (
                <li key={r.slug}>
                  <Link href={`/help/${r.slug}`} className="text-[var(--accent)] underline-offset-2 hover:underline">
                    {r.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className={rail}>
          <h2 className={railHead}>Did this solve it?</h2>
          <DidThisHelp slug={article.slug} title={article.title} chatOpen={chatOpen && isVenue} />
        </div>
      </aside>
    </div>
  );
}
