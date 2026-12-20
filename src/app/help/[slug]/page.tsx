import fs from "node:fs";
import path from "node:path";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, LifeBuoy, Lightbulb } from "lucide-react";
import { HELP_ARTICLES, helpArticle } from "@/lib/help/articles";
import { Card } from "@/components/ui/card";
import { buttonStyles } from "@/components/ui/button";

export function generateStaticParams() {
  return HELP_ARTICLES.map((a) => ({ slug: a.slug }));
}

const hasImage = (name: string) => fs.existsSync(path.join(process.cwd(), "public", "help", `${name}.jpg`));

function Paragraphs({ lines }: { lines: string[] }) {
  const out: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) out.push(<ul key={`l${out.length}`} className="ml-5 list-disc space-y-1">{list.map((l) => <li key={l}>{l}</li>)}</ul>);
    list = [];
  };
  for (const l of lines) {
    if (l.startsWith("- ")) list.push(l.slice(2));
    else {
      flush();
      out.push(<p key={`p${out.length}`}>{l}</p>);
    }
  }
  flush();
  return <div className="flex flex-col gap-3 text-[15px] leading-relaxed text-zinc-700">{out}</div>;
}

/** One guide article: sections with screenshots and worked examples. */
export default async function HelpArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = helpArticle(slug);
  if (!article) notFound();
  const sameGroup = HELP_ARTICLES.filter((a) => a.group === article.group && a.slug !== article.slug);

  return (
    <article className="flex flex-col gap-8">
      <div>
        <Link href="/help" className="text-sm text-zinc-500 hover:text-zinc-800">
          Guide · {article.group}
        </Link>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-900">{article.title}</h1>
        <p className="mt-2 text-base text-zinc-500">{article.summary}</p>
        {article.audience && article.audience !== "everyone" && (
          <p className="mt-2 text-xs text-zinc-400">For {article.audience === "owners" ? "owners" : "owners and managers"}.</p>
        )}
      </div>

      {article.sections.map((s) => (
        <section key={s.heading} className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold text-zinc-900">{s.heading}</h2>
          <Paragraphs lines={s.body} />
          {s.image && hasImage(s.image) && (
            <figure className="overflow-hidden rounded-xl border border-zinc-200 bg-white [box-shadow:var(--shadow-sm)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/help/${s.image}.jpg`} alt={s.caption ?? s.heading} className="w-full" loading="lazy" />
              {s.caption && <figcaption className="border-t border-zinc-100 px-4 py-2 text-xs text-zinc-500">{s.caption}</figcaption>}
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

      <div className="flex flex-wrap gap-2">
        {article.openHref && (
          <Link href={article.openHref} className={buttonStyles("primary", "sm")}>
            {article.openLabel ?? "Open it"} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
        <Link href="/support" className={buttonStyles("secondary", "sm")}>
          <LifeBuoy className="h-3.5 w-3.5" /> Still stuck? Ask us
        </Link>
      </div>

      {sameGroup.length > 0 && (
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400">Also in {article.group}</p>
          <ul className="mt-2 flex flex-col gap-1">
            {sameGroup.map((a) => (
              <li key={a.slug}>
                <Link href={`/help/${a.slug}`} className="text-sm text-[var(--accent)] hover:underline">
                  {a.title}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </article>
  );
}
