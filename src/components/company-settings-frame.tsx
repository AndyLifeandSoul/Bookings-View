import { requireAdminSession } from "@/lib/admin/require-admin-session";
import { pickSettingsVenue } from "@/lib/admin/settings-venue";
import { SettingsShell } from "@/components/settings-shell";
import { getBusinessType } from "@/lib/business/get-business-type";

/** The settings frame for company-wide pages (Team, Venues, Plan): the sidebar links to the venue last open. */
export async function CompanySettingsFrame({ crumb, children }: { crumb: string; children: React.ReactNode }) {
  const session = await requireAdminSession();
  const [{ venue }, businessType] = await Promise.all([pickSettingsVenue(session), getBusinessType(session.companyId)]);
  return (
    <SettingsShell slug={venue?.slug ?? null} role={session.role} businessType={businessType} crumb={crumb}>
      {children}
    </SettingsShell>
  );
}
