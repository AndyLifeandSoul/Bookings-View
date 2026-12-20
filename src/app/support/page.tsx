import Link from "next/link";
import { getCurrentStaffSession } from "@/lib/auth/session";
import { activeVenuesFor } from "@/lib/staff/venue-access";
import { SUPPORT_HOURS_TEXT, TOPICS, URGENCIES } from "@/lib/support/hours";
import { Card } from "@/components/ui/card";
import { ContactForm } from "@/components/support/contact-form";
import { sendSupportRequest } from "./actions";

export const dynamic = "force-dynamic";

/**
 * Contact us: reached from an article that didn't help, or a search that
 * found nothing. Requests land in HQ's Support and are answered by email
 * and in Your requests.
 */
export default async function ContactPage({ searchParams }: { searchParams: Promise<{ venue?: string; subject?: string; article?: string }> }) {
  const session = (await getCurrentStaffSession())!;
  const q = await searchParams;
  const venues = await activeVenuesFor(session);
  const venueDefault = q.venue ?? session.venueSlug ?? venues[0]?.slug ?? "";

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex max-w-3xl flex-col gap-5">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">Contact us</h1>
          <p className="mt-1 text-zinc-500">
            Tell us what&apos;s wrong and how urgent it is, and we&apos;ll tell you when to expect a reply. Most answers are quicker in{" "}
            <Link href="/help" className="text-[var(--accent)] underline">
              the guide
            </Link>
            .
          </p>
        </div>
        <Card>
          <ContactForm
            action={sendSupportRequest}
            venues={venues.map((v) => ({ slug: v.slug, name: v.name }))}
            venueDefault={venueDefault}
            subject={q.subject ?? ""}
            article={q.article ?? ""}
            topics={TOPICS}
            urgencies={URGENCIES}
          />
        </Card>
      </div>
      <Card className="flex flex-col gap-2 text-sm text-zinc-600">
        <h2 className="text-sm font-semibold text-zinc-900">When we&apos;re around</h2>
        <p>{SUPPORT_HOURS_TEXT}</p>
        <p>When chat is open, Chat with us shows in the bottom right corner of every page.</p>
      </Card>
    </div>
  );
}
