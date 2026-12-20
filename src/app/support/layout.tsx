import { redirect } from "next/navigation";
import { getCurrentStaffSession } from "@/lib/auth/session";
import { TopBar } from "@/components/top-bar";
import { managerNav } from "@/lib/nav";
import { isHqEmail } from "@/lib/hq/is-hq-email";
import { AppBanners } from "@/components/app-banners";
import { prisma } from "@/lib/db/client";
import { HelpTabs } from "../help/help-tabs";
import { ChatLauncher } from "@/components/support/chat-launcher";

export const dynamic = "force-dynamic";

/** Help and support (the guide, what's new, your requests), for every login: the same top bar they have everywhere else. */
export default async function SupportLayout({ children }: { children: React.ReactNode }) {
  const session = await getCurrentStaffSession();
  if (!session) redirect("/login?next=/support");
  const v = session.venueSlug;
  const requests = await prisma.supportThread.count({ where: { companyId: session.companyId, ...(session.role === "STAFF" ? { staffUserId: session.staffUserId } : {}) } });
  const nav =
    session.role === "STAFF" && v
      ? [
          { href: `/staff/${v}/diary`, label: "Diary", icon: "calendar" as const },
          { href: `/staff/${v}/enquiries`, label: "Enquiries", icon: "inbox" as const },
          { href: `/staff/${v}/floor`, label: "Floor", icon: "floor" as const },
          { href: `/staff/${v}/guest-list`, label: "Guest list", icon: "guestlist" as const },
          { href: `/staff/${v}/messages`, label: "Messages", icon: "messages" as const },
        ]
      : managerNav({ unread: 0, isHq: session.role === "OWNER" && isHqEmail(session.email) });
  return (
    <>
      <TopBar navItems={nav} userName={session.name} userRole={session.role} />
      <AppBanners session={session} />
      <ChatLauncher session={session} />
      <div className="animate-in page flex-1">
        <HelpTabs hasRequests={requests > 0} />
        {children}
      </div>
    </>
  );
}
