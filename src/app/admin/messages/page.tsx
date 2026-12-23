import { requireAdminSession } from "@/lib/admin/require-admin-session";
import { staffVenueIds, venueWhere } from "@/lib/staff/venue-access";
import { loadInbox } from "@/lib/staff/inbox";
import { InboxList } from "@/components/messages/inbox-list";

export const dynamic = "force-dynamic";

/**
 * Messages across every venue this login can use (the admin top bar): guest
 * replies from the last few weeks, unread first. OWNER/MANAGER only
 * (requireAdminSession and the admin layout both block STAFF); a STAFF
 * login uses its venue's own Messages page.
 */
export default async function AdminMessagesPage() {
  const session = await requireAdminSession();
  const scope = await staffVenueIds(session);
  const rows = await loadInbox(venueWhere(scope));
  return (
    <div className="animate-in page">
      <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Messages</h1>
      <InboxList rows={rows} showVenue />
    </div>
  );
}
