import Link from "next/link";
import { notFound } from "next/navigation";
import { HELP_GROUPS } from "@/lib/help/articles";
import { articlesForLogin } from "@/lib/help/for-login";
import { Card } from "@/components/ui/card";

/** One section of the guide: its articles. */
export default async function HelpGroup({ params }: { params: Promise<{ group: string }> }) {
  const { group } = await params;
  const g = HELP_GROUPS.find((x) => x.slug === group);
  if (!g) notFound();
  const articles = (await articlesForLogin()).filter((a) => a.group === g.name);
  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-sm text-zinc-500">
          <Link href="/help" className="underline">
            Help
          </Link>{" "}
          / {g.name}
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-900">{g.name}</h1>
        <p className="mt-1 text-zinc-500">{g.blurb}</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {articles.map((a) => (
          <Link key={a.slug} href={`/help/${a.slug}`}>
            <Card interactive className="h-full">
              <span className="block text-base font-semibold text-zinc-900">{a.title}</span>
              <span className="mt-1 block text-sm text-zinc-500">{a.summary}</span>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
