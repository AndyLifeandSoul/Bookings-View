import { redirect } from "next/navigation";
import { getCurrentStaffSession } from "@/lib/auth/session";
import { TopBar } from "@/components/top-bar";
import { managerNav } from "@/lib/nav";
import { isHqEmail } from "@/lib/hq/is-hq-email";
import { AppBanners } from "@/components/app-banners";

export const dynamic = "force-dynamic";

/** Help and support, for every login: the same top bar they have everywhere else. */
export default async function SupportLayout({ children }: { children: React.ReactNode }) {
  const session = await getCurrentStaffSession();
  if (!session) redirect("/login?next=/support");
  const v = session.venueSlug;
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
      <div className="flex-1 px-4 py-8 sm:px-8 sm:py-10">
        <div className="animate-in mx-auto max-w-4xl">{children}</div>
      </div>
    </>
  );
}
