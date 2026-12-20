"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Guide and (once there are some) Your requests. Contacting us comes from an article that didn't help. */
export function HelpTabs({ hasRequests }: { hasRequests: boolean }) {
  const pathname = usePathname();
  // One tab on its own says nothing: only show the row once there are requests to switch to.
  if (!hasRequests) return null;
  const tabs = [
    { href: "/help", label: "Guide", on: pathname.startsWith("/help") },
    { href: "/support/requests", label: "Your requests", on: pathname.startsWith("/support") },
  ];
  return (
    <nav className="mb-8 flex gap-1 border-b border-zinc-200">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${t.on ? "border-[var(--accent)] text-zinc-900" : "border-transparent text-zinc-500 hover:text-zinc-800"}`}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
