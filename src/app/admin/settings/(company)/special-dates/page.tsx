import { requireAdminSession } from "@/lib/admin/require-admin-session";
import { Card } from "@/components/ui/card";
import { SpecialDatesImport } from "./import-form";
import { SettingsHeader } from "@/components/settings-ui";

export const dynamic = "force-dynamic";

/** Seasonal hours for many venues at once, from a spreadsheet (audit D10). */
export default async function SpecialDatesImportPage() {
  await requireAdminSession();
  return (
    <div>
      <SettingsHeader
        title="Special dates for several venues"
        intro="Christmas hours, bank holidays and closures for several venues in one go, from a spreadsheet. Dates a venue already has a special date on are left as they are."
        help="hours"
      />
      <Card className="p-5">
        <SpecialDatesImport />
      </Card>
    </div>
  );
}
