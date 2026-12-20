import Link from "next/link";
import { WHATS_NEW } from "@/lib/help/whats-new";
import { Card } from "@/components/ui/card";

const longDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** Every change to Book Me In that venues would notice. */
export default function WhatsNew() {
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">What&apos;s new</h1>
      <Card padded={false}>
        <ul className="divide-y divide-zinc-100">
          {WHATS_NEW.map((w) => (
            <li key={w.title} className="flex flex-wrap gap-x-8 gap-y-1 px-5 py-3.5 text-sm">
              <span className="w-36 shrink-0 text-zinc-500">{longDate(w.date)}</span>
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
  );
}
