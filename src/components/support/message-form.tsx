import { ActionForm, type ActionResult } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { buttonStyles } from "@/components/ui/button";

/** Reply box under a conversation, with an optional screenshot. */
export function MessageForm({
  action,
  hidden,
  placeholder,
  submit = "Send",
  extra,
}: {
  action: (formData: FormData) => Promise<ActionResult>;
  hidden: Record<string, string>;
  placeholder: string;
  submit?: string;
  extra?: React.ReactNode;
}) {
  return (
    <ActionForm action={action} encType="multipart/form-data" className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <textarea name="message" rows={3} required placeholder={placeholder} className="rounded-md border border-zinc-300 px-3 py-2 text-sm" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-xs text-zinc-500">
          Screenshot (optional)
          <input type="file" name="screenshot" accept="image/png,image/jpeg,image/webp" className="text-xs" />
        </label>
        <div className="flex items-center gap-2">
          {extra}
          <SubmitButton label={submit} pendingLabel="Sending..." className={buttonStyles("primary", "sm")} />
        </div>
      </div>
    </ActionForm>
  );
}
