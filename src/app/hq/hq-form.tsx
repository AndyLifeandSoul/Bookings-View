"use client";

import { useActionState } from "react";
import type { HqResult } from "./actions";

/**
 * A small form for an HQ action. Shows the action's error, or what it did,
 * and a new password once (it's only kept as a hash, so pass it on now).
 */
export function HqForm({
  action,
  hidden,
  submit,
  confirm,
  className,
  children,
}: {
  action: (prev: HqResult, formData: FormData) => Promise<HqResult>;
  hidden?: Record<string, string>;
  submit: string;
  confirm?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      className={className ?? "flex flex-col gap-3"}
    >
      {Object.entries(hidden ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {pending ? "Working..." : submit}
        </button>
        {state?.error && <span className="text-sm text-[var(--danger)]">{state.error}</span>}
        {state?.done && (
          <span className="text-sm text-zinc-700">
            {state.done}{" "}
            {state.password && <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-zinc-900">{state.password}</code>}
          </span>
        )}
      </div>
      {state?.password && <span className="text-xs text-zinc-500">Shown once. Pass it on now; it isn&apos;t stored anywhere you can see again.</span>}
    </form>
  );
}
