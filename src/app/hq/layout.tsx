import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { requireHqSession } from "@/lib/hq/require-hq";
import { TopBar } from "@/components/top-bar";
import { managerNav } from "@/lib/nav";
import { HqNav } from "./hq-nav";

export const dynamic = "force-dynamic";

/** HQ's frame: the usual top bar, and HQ's sections down the left. Open only to HQ logins (lib/hq/require-hq.ts). */
function weekAgo(): Date {
  return new Date(new Date().getTime() - 7 * 24 * 60 * 60 * 1000);
}

export default async function HqLayout({ children }: { children: React.ReactNode }) {
  const session = await requireHqSession();
  const [support, enquiries] = await asSystem("hq", () =>
    Promise.all([
      prisma.supportThread.count({ where: { status: "OPEN" } }),
      prisma.websiteEnquiry.count({ where: { createdAt: { gte: weekAgo() } } }),
    ]),
  );
  return (
    <>
      <TopBar navItems={managerNav({ unread: 0, isHq: true })} userName={session.name} userRole={session.role} />
      <div className="flex-1 px-4 py-8 sm:px-8 sm:py-10">
        <div className="mx-auto flex max-w-[120rem] gap-10">
          <aside className="hidden w-52 shrink-0 lg:block">
            <div className="sticky top-[calc(var(--topbar-h,56px)+24px)]">
              <p className="px-2.5 pb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">Book Me In HQ</p>
              <HqNav counts={{ support, enquiries }} />
            </div>
          </aside>
          <div className="animate-in min-w-0 flex-1">
            <details className="mb-6 rounded-lg border border-zinc-200 bg-white px-3 py-2 lg:hidden">
              <summary className="cursor-pointer text-sm font-medium text-zinc-700">HQ sections</summary>
              <div className="mt-2">
                <HqNav counts={{ support, enquiries }} />
              </div>
            </details>
            {children}
          </div>
        </div>
      </div>
    </>
  );
}
