import { requireStaffVenue } from "@/lib/staff/require-staff-venue";
import { loadInbox } from "@/lib/staff/inbox";
import { InboxList } from "@/components/messages/inbox-list";

export const dynamic = "force-dynamic";

/** This venue's Messages: guest replies from the last few weeks, unread first. */
export default async function MessagesPage({ params }: { params: Promise<{ venueSlug: string }> }) {
  const { venueSlug } = await params;
  const { venue } = await requireStaffVenue(venueSlug);
  const rows = await loadInbox({ venueId: venue.id });
  return (
    <div className="animate-in page">
      <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Messages</h1>
      <InboxList rows={rows} showVenue={false} timeZone={venue.timezone} />
    </div>
  );
}
