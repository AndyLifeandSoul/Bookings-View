import { Briefcase, Cake, Heart, PartyPopper, Sparkles, TreePine, Wine } from "lucide-react";
import { occasionLabel } from "@/lib/bookings/occasions";

/**
 * A booking's special occasion (Birthday, Anniversary...) as a small
 * coloured label with its own icon, so staff see it on the diary, the
 * bookings list and the booking itself without opening anything.
 */
const STYLE: Record<string, { icon: React.ComponentType<{ className?: string; strokeWidth?: number }>; className: string }> = {
  BIRTHDAY: { icon: Cake, className: "bg-pink-100 text-pink-800 ring-pink-200" },
  ANNIVERSARY: { icon: Heart, className: "bg-rose-100 text-rose-800 ring-rose-200" },
  DATE: { icon: Wine, className: "bg-fuchsia-100 text-fuchsia-800 ring-fuchsia-200" },
  CELEBRATION: { icon: PartyPopper, className: "bg-amber-100 text-amber-900 ring-amber-200" },
  WORK: { icon: Briefcase, className: "bg-sky-100 text-sky-800 ring-sky-200" },
  CHRISTMAS: { icon: TreePine, className: "bg-emerald-100 text-emerald-800 ring-emerald-200" },
};
const FALLBACK = { icon: Sparkles, className: "bg-violet-100 text-violet-800 ring-violet-200" };

export function OccasionBadge({ occasion, size = "sm", className = "" }: { occasion: string | null | undefined; size?: "xs" | "sm"; className?: string }) {
  const label = occasionLabel(occasion);
  if (!occasion || !label) return null;
  const { icon: Icon, className: tone } = STYLE[occasion] ?? FALLBACK;
  return (
    <span
      title={label}
      className={`inline-flex max-w-full shrink-0 items-center gap-1 rounded-full font-semibold ring-1 ring-inset ${tone} ${
        size === "xs" ? "px-1.5 py-px text-[10px] leading-4" : "px-2 py-0.5 text-[11px]"
      } ${className}`}
    >
      <Icon className={size === "xs" ? "h-2.5 w-2.5 shrink-0" : "h-3 w-3 shrink-0"} strokeWidth={2.5} />
      <span className="truncate">{label}</span>
    </span>
  );
}
