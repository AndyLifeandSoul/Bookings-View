import { Store, Clock, LayoutGrid, Tag, SlidersHorizontal, CreditCard, Mail, UtensilsCrossed, Gift, TicketPercent, Globe, Upload, Users, Building2, BadgeCheck, type LucideIcon } from "lucide-react";
import type { SettingsIcon as IconName } from "@/lib/admin/settings-map";

const ICONS: Record<IconName, LucideIcon> = {
  store: Store,
  clock: Clock,
  grid: LayoutGrid,
  tag: Tag,
  rules: SlidersHorizontal,
  card: CreditCard,
  mail: Mail,
  menu: UtensilsCrossed,
  gift: Gift,
  offer: TicketPercent,
  globe: Globe,
  upload: Upload,
  team: Users,
  venues: Building2,
  plan: BadgeCheck,
};

export function SettingsIcon({ name, className = "h-4 w-4" }: { name: IconName; className?: string }) {
  const Icon = ICONS[name];
  return <Icon className={className} strokeWidth={2} />;
}
