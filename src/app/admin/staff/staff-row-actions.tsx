"use client";

import { useActionState } from "react";
import { toggleStaffActive, resetStaffPassword, turnOffStaffTwoStep, unlockStaff, setStaffExtraVenues, type CreateStaffResult } from "./actions";
import type { ActionResult } from "@/components/action-form";

export function ToggleActiveButton({ id, active }: { id: string; active: boolean }) {
  const [, formAction, pending] = useActionState<ActionResult, FormData>(
    async (_prevState, formData) => toggleStaffActive(formData),
    undefined,
  );
  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        className={`text-sm font-medium underline decoration-dotted underline-offset-2 transition-colors disabled:opacity-50 ${
          active ? "text-[var(--danger)] hover:text-red-800" : "text-[var(--success-soft-text)] hover:text-green-900"
        }`}
      >
        {pending ? "…" : active ? "Deactivate" : "Reactivate"}
      </button>
    </form>
  );
}

export function ResetPasswordButton({ id }: { id: string }) {
  const [state, formAction, pending] = useActionState<CreateStaffResult, FormData>(
    async (_prevState, formData) => resetStaffPassword(formData),
    undefined,
  );

  if (state?.generatedPassword) {
    return (
      <span className="animate-in text-xs">
        New password: <code className="rounded bg-zinc-100 px-1 py-0.5 font-mono">{state.generatedPassword}</code>
      </span>
    );
  }

  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        className="text-sm font-medium text-zinc-500 underline decoration-dotted underline-offset-2 transition-colors hover:text-[var(--accent)] disabled:opacity-50"
      >
        {pending ? "…" : "Reset password"}
      </button>
    </form>
  );
}

function SmallAction({ id, label, action, confirmText }: { id: string; label: string; action: (fd: FormData) => Promise<ActionResult>; confirmText?: string }) {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(async (_prev, fd) => action(fd), undefined);
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (confirmText && !window.confirm(confirmText)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        className="text-sm font-medium text-zinc-500 underline decoration-dotted underline-offset-2 transition-colors hover:text-[var(--accent)] disabled:opacity-50"
      >
        {pending ? "…" : label}
      </button>
      {state?.error ? <span className="ml-2 text-xs text-[var(--danger)]">{state.error}</span> : null}
    </form>
  );
}

export function TurnOffTwoStepButton({ id }: { id: string }) {
  return <SmallAction id={id} label="Turn off two-step" action={turnOffStaffTwoStep} confirmText="Turn off two-step sign-in for this login? They'll sign in with just their password until they set it up again." />;
}

export function UnlockButton({ id }: { id: string }) {
  return <SmallAction id={id} label="Unlock" action={unlockStaff} />;
}

/** "Also uses" for a STAFF login: tick the other venues it can switch to (shared buildings). */
export function ExtraVenuesControl({
  id,
  ownVenueId,
  venues,
  selected,
  manager = false,
}: {
  id: string;
  ownVenueId: string | null;
  venues: { id: string; name: string }[];
  selected: string[];
  /** A manager's whole list of venues, rather than a staff login's extra ones. */
  manager?: boolean;
}) {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(async (_prev, fd) => setStaffExtraVenues(fd), undefined);
  const others = venues.filter((v) => v.id !== ownVenueId);
  return (
    <details className="mt-1 text-xs">
      <summary className="cursor-pointer text-zinc-500 underline decoration-dotted underline-offset-2 hover:text-[var(--accent)]">
        {manager ? "Change venues" : selected.length ? "Change other venues" : "Add another venue"}
      </summary>
      <form action={formAction} className="mt-2 flex flex-col gap-1.5 rounded-md border border-zinc-200 bg-white p-2.5">
        <input type="hidden" name="id" value={id} />
        <span className="text-zinc-500">{manager ? "Looks after:" : "Can also switch to:"}</span>
        {others.map((v) => (
          <label key={v.id} className="flex items-center gap-2 text-sm text-zinc-700">
            <input type="checkbox" name="extraVenueId" value={v.id} defaultChecked={selected.includes(v.id)} className="h-4 w-4 rounded border-zinc-300" />
            {v.name}
          </label>
        ))}
        <button type="submit" disabled={pending} className="mt-1 self-start rounded-md bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50">
          {pending ? "Saving..." : "Save"}
        </button>
        {state?.error ? <span className="text-[var(--danger)]">{state.error}</span> : null}
      </form>
    </details>
  );
}
