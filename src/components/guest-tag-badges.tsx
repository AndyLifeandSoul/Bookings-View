import { Star } from "lucide-react";

/**
 * A guest's tags (VIP, Regular and so on) as small badges. The tags live on
 * the guest's record, so they show on every booking until staff remove
 * them. VIP gets a star, the same as on the diary.
 */
export function GuestTagBadges({ tags, size = "sm" }: { tags: string[]; size?: "sm" | "xs" }) {
  if (tags.length === 0) return null;
  const text = size === "xs" ? "text-[11px] px-2 py-0.5" : "text-xs px-2.5 py-0.5";
  return (
    <>
      {tags.map((t) => (
        <span
          key={t}
          className={`inline-flex items-center gap-1 rounded-full font-semibold ${text} ${
            t === "VIP" ? "bg-amber-100 text-amber-900" : "bg-[var(--accent-soft)] text-[var(--accent-soft-text)]"
          }`}
        >
          {t === "VIP" && <Star className="h-3 w-3" strokeWidth={2.5} aria-hidden />}
          {t}
        </span>
      ))}
    </>
  );
}
