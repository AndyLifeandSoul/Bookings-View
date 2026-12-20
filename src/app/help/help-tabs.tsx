"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Guide, What's new and (once there are some) Your requests. Contacting us comes from an article that didn't help. */
export function HelpTabs({ hasRequests }: { hasRequests: boolean }) {
  const pathname = usePathname();
  const tabs = [
    { href: "/help", label: "Guide", on: pathname === "/help" || (pathname.startsWith("/help/") && !pathname.startsWith("/help/whats-new")) },
    { href: "/help/whats-new", label: "What's new", on: pathname.startsWith("/help/whats-new") },
    ...(hasRequests ? [{ href: "/support/requests", label: "Your requests", on: pathname.startsWith("/support") }] : []),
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
