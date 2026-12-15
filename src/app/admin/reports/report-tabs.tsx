import Link from "next/link";

/** Overview | Payments, at the top of Reports. Keeps the chosen venue when switching. */
export function ReportTabs({ active, venueId }: { active: "overview" | "payments"; venueId?: string }) {
  const qs = venueId ? `?venueId=${encodeURIComponent(venueId)}` : "";
  const tab = (key: "overview" | "payments", href: string, label: string) => (
    <Link
      href={href + qs}
      aria-current={active === key ? "page" : undefined}
      className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${active === key ? "bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200" : "text-zinc-600 hover:text-zinc-900"}`}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Reports" className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 p-1">
      {tab("overview", "/admin/reports", "Overview")}
      {tab("payments", "/admin/reports/payments", "Payments")}
    </nav>
  );
}
