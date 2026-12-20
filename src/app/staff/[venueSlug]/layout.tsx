import { requireStaffVenue } from "@/lib/staff/require-staff-venue";
import { venuesForSession } from "@/lib/staff/venue-access";
import { getUnreadMessageCount } from "@/lib/staff/get-unread-message-count";
import { getPendingEnquiryCount } from "@/lib/staff/get-pending-enquiry-count";
import { getAttentionCounts } from "@/lib/staff/get-attention-counts";
import { TopBar } from "@/components/top-bar";
import { managerNav } from "@/lib/nav";
import { AppBanners } from "@/components/app-banners";
import { ChatLauncher } from "@/components/support/chat-launcher";
import { isHqEmail } from "@/lib/hq/require-hq";
import { VenueSwitcher } from "@/components/venue-switcher";
import { StaffNameProvider } from "@/components/staff-name";
import { getBusinessInfo } from "@/lib/business/get-business-type";

export const dynamic = "force-dynamic";

/**
 * Top-level chrome for the whole /staff/[venueSlug] app. Staff logins get
 * the short bar (Diary, Enquiries, Floor, Guest list, Messages); owners
 * and managers get the same bar they have everywhere (lib/nav.ts), opened
 * on this venue. List view stays a secondary link off the Diary page.
 *
 * Unlike /admin's top-level layout, this one IS venue-scoped (every route
 * under here has a venueSlug), so the venue switcher lives in this bar,
 * for OWNER/MANAGER sessions only, same reasoning as everywhere else it's
 * used (a STAFF session only has the one venue it's tied to).
 */
export default async function StaffVenueLayout({
  children,
  modal,
  params,
}: {
  children: React.ReactNode;
  /** The @modal parallel-route slot - the intercepted booking overlay when one is open, otherwise null. See @modal/default.tsx and @modal/(.)bookings/[id]/page.tsx. */
  modal: React.ReactNode;
  params: Promise<{ venueSlug: string }>;
}) {
  const { venueSlug } = await params;
  const { session, venue } = await requireStaffVenue(venueSlug);

  const [venues, unreadCount, enquiryCount, business] = await Promise.all([
    venuesForSession(session),
    getUnreadMessageCount(venue.id),
    getPendingEnquiryCount(venue.id),
    getBusinessInfo(session.companyId),
  ]);
  const attention = venues.length > 1 ? await getAttentionCounts(venues.map((v) => v.id)) : {};

  return (
    <StaffNameProvider required={session.role === "STAFF"} venueLabel={session.name}>
      <TopBar
        navItems={
          session.role === "STAFF"
            ? [
                { href: `/staff/${venue.slug}/diary`, label: "Diary", fallback: true, icon: "calendar" },
                { href: `/staff/${venue.slug}/enquiries`, label: enquiryCount > 0 ? `Enquiries (${enquiryCount})` : "Enquiries", icon: "inbox" },
                ...(business.features.tables ? [{ href: `/staff/${venue.slug}/floor`, label: "Floor", icon: "floor" as const }] : []),
                ...(business.features.guestList ? [{ href: `/staff/${venue.slug}/guest-list`, label: "Guest list", icon: "guestlist" as const }] : []),
                { href: `/staff/${venue.slug}/messages`, label: unreadCount > 0 ? `Messages (${unreadCount})` : "Messages", icon: "messages" },
              ]
            : managerNav({ venueSlug: venue.slug, unread: unreadCount, enquiries: enquiryCount, isHq: session.role === "OWNER" && isHqEmail(session.email) })
        }
        userName={session.name}
        userRole={session.role}
        rightExtra={
          <div className="flex items-center gap-3">
            {/* The switcher already shows the venue; the plain name is for logins with only one venue. */}
            {venues.length <= 1 && <span className="text-sm font-medium text-zinc-200">{venue.name}</span>}
            <VenueSwitcher venues={venues} currentSlug={venue.slug} variant="dark" attention={attention} />
          </div>
        }
      />
      <AppBanners session={session} />
      <ChatLauncher session={session} />
      <div className="flex-1">{children}</div>
      {modal}
    </StaffNameProvider>
  );
}
