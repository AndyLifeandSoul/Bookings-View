import Link from "next/link";
import { requireAdminSession } from "@/lib/admin/require-admin-session";
import { Card } from "@/components/ui/card";
import { SpecialDatesImport } from "./import-form";

export const dynamic = "force-dynamic";

/** Seasonal hours for many venues at once, from a spreadsheet (audit D10). */
export default async function SpecialDatesImportPage() {
  await requireAdminSession();
  return (
    <div className="animate-in mx-auto max-w-5xl px-4 py-8 sm:px-8 sm:py-10">
      <Link href="/admin/settings" className="text-sm text-zinc-500 hover:text-zinc-800">Settings</Link>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">Import special dates</h1>
      <p className="mt-1 max-w-2xl text-sm text-zinc-500">
        Christmas hours, bank holidays and closures for several venues in one go. Use one row per venue and date range; &quot;all&quot; as the venue applies a row to every venue. Leave the opening and closing times blank to close. Dates a venue already has a special date on are left as they are.
      </p>
      <Card className="mt-6 p-5">
        <SpecialDatesImport />
      </Card>
    </div>
  );
}
