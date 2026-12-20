import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { requireHqSession } from "@/lib/hq/require-hq";
import { Card } from "@/components/ui/card";
import { HqForm } from "../hq-form";
import { saveHqSettings } from "../actions";
import { saveInvoicePaymentText } from "../invoice-actions";
import { ChatSwitch } from "../chat-switch";

export const dynamic = "force-dynamic";

/** Who support emails go to, and live chat. */
export default async function HqSettingsPage() {
  await requireHqSession();
  const settings = await asSystem("hq", () => prisma.hqSetting.findUnique({ where: { id: "hq" } }));
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">HQ settings</h1>
      </div>
      <Card className="flex flex-col gap-3">
        <h2 className="text-base font-semibold text-zinc-900">Live chat</h2>
        <p className="text-sm text-zinc-500">
          Venues can start a chat when you&apos;re online and it&apos;s Monday to Friday, 10:30am to 3:30pm. Any other time, what they send becomes a request in Support and is emailed to the addresses below.
        </p>
        <ChatSwitch online={settings?.chatOnline ?? false} />
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="text-base font-semibold text-zinc-900">Support emails</h2>
        <p className="text-sm text-zinc-500">New requests, and chat messages sent while nobody has Support open, are emailed here. Separate several with commas.</p>
        <HqForm action={saveHqSettings} submit="Save">
          <input name="supportEmails" defaultValue={settings?.supportEmails ?? "andy@appright.co.uk"} className="rounded-md border border-zinc-300 px-3 py-2 text-sm" />
        </HqForm>
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="text-base font-semibold text-zinc-900">On every invoice</h2>
        <p className="text-sm text-zinc-500">How to pay: your bank details and payment terms. Printed under &quot;How to pay&quot; on every invoice PDF, including old ones when they&apos;re downloaded again.</p>
        <HqForm action={saveInvoicePaymentText} submit="Save">
          <textarea name="invoicePaymentText" rows={4} defaultValue={settings?.invoicePaymentText ?? ""} placeholder="Bank transfer to Appright Ltd, sort code ..., account ..., quoting the invoice number." className="rounded-md border border-zinc-300 px-3 py-2 text-sm" />
        </HqForm>
      </Card>
    </div>
  );
}
