"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/components/action-form";
import { buttonStyles } from "@/components/ui/button";
import { updateOverride } from "./actions";
import { DeleteOverrideButton } from "./delete-override-button";
import { OverrideFields, type OverrideInitial } from "./override-form";

/**
 * One special date in the list, with Edit and Remove. Edit opens the same
 * fields used to add one, filled in, right under the row; saving changes
 * it in place.
 */
export function OverrideRow({
  id,
  venueId,
  dates,
  status,
  hours,
  note,
  initial,
  muted = false,
  privateHire = true,
}: {
  id: string;
  venueId: string;
  dates: string;
  status: React.ReactNode;
  hours: string;
  note: string | null;
  initial: OverrideInitial;
  /** Past dates are shown greyed out. */
  muted?: boolean;
  /** Whether "Private hire only" is offered (hospitality only). */
  privateHire?: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(async (_prev, formData) => {
    const result = await updateOverride(formData);
    if (!result?.error) {
      setEditing(false);
      router.refresh();
    }
    return result;
  }, undefined);

  return (
    <>
      <tr className={`border-b border-zinc-50 transition-colors last:border-0 ${editing ? "bg-[var(--accent-soft)]/40" : "hover:bg-[var(--accent-soft)]/40"}`}>
        <td className={`px-4 py-3 font-medium ${muted ? "text-zinc-500" : "text-zinc-900"}`}>{dates}</td>
        <td className="px-4 py-3">{status}</td>
        <td className={`px-4 py-3 ${muted ? "text-zinc-500" : ""}`}>{hours}</td>
        <td className="px-4 py-3 text-zinc-500">{note ?? "-"}</td>
        <td className="px-4 py-3">
          <div className="flex items-center justify-end gap-4">
            <button
              type="button"
              onClick={() => setEditing((e) => !e)}
              className="text-sm font-medium text-[var(--accent)] underline decoration-dotted underline-offset-2 hover:text-[var(--accent-hover)]"
            >
              {editing ? "Close" : "Edit"}
            </button>
            <DeleteOverrideButton id={id} venueId={venueId} />
          </div>
        </td>
      </tr>
      {editing && (
        <tr className="border-b border-zinc-100 bg-[var(--accent-soft)]/20">
          <td colSpan={5} className="px-4 py-4">
            <form action={formAction} className="flex flex-col gap-5">
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="venueId" value={venueId} />
              <OverrideFields initial={initial} privateHire={privateHire} />
              {state?.error && <p className="text-sm text-[var(--danger)]">{state.error}</p>}
              <div className="flex gap-2">
                <button type="submit" disabled={pending} className={buttonStyles("primary", "md")}>
                  {pending ? "Saving..." : "Save changes"}
                </button>
                <button type="button" onClick={() => setEditing(false)} className={buttonStyles("ghost", "md")}>
                  Cancel
                </button>
              </div>
            </form>
          </td>
        </tr>
      )}
    </>
  );
}
