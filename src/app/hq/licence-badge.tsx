import { Badge } from "@/components/ui/badge";
import { LICENCE_LABEL, type LicenceStatus } from "@/lib/hq/licence";

export function LicenceBadge({ status, reminder }: { status: string; reminder?: { kind: "due" | "lapsed" } | null }) {
  if (reminder?.kind === "lapsed" || status === "LAPSED") return <Badge variant="danger">Lapsed</Badge>;
  if (reminder?.kind === "due") return <Badge variant="warning">Renewal due</Badge>;
  const variant = status === "ACTIVE" ? "success" : status === "TRIAL" ? "info" : "neutral";
  return <Badge variant={variant}>{LICENCE_LABEL[status as LicenceStatus] ?? status}</Badge>;
}
