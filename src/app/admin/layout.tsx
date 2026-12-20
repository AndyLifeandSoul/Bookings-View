import { requireAdminSession } from "@/lib/admin/require-admin-session";
import { getUnreadMessageCountAllVenues } from "@/lib/staff/get-unread-message-count";
import { TopBar } from "@/components/top-bar";
import { staffVenueIds } from "@/lib/staff/venue-access";
import { managerNav } from "@/lib/nav";
import { AppBanners } from "@/components/app-banners";
import { ChatLauncher } from "@/components/support/chat-launcher";
import { isHqEmail } from "@/lib/hq/require-hq";

export const dynamic = "force-dynamic";

/**
 * Top bar for the whole /admin app: the same bar owners and managers see
 * in the diary (see lib/nav.ts). Staff and Team now live in Settings.
 *
 * Auth/role boundary: proxy.ts already blocks a STAFF-role session from
 * /admin entirely, but requireAdminSession() re-checks here too, a layout
 * reading identity straight off the cookie shouldn't assume the proxy ran.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdminSession();
  const unreadCount = await getUnreadMessageCountAllVenues(await staffVenueIds(session));

  return (
    <>
      <TopBar
        navItems={managerNav({ unread: unreadCount, isHq: session.role === "OWNER" && isHqEmail(session.email) })}
        userName={session.name}
        userRole={session.role}
      />
      <AppBanners session={session} />
      <ChatLauncher session={session} />
      <div className="flex-1">{children}</div>
    </>
  );
}
