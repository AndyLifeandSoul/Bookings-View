"use client";

import { useState, useTransition } from "react";
import { buttonStyles } from "@/components/ui/button";
import { changeOwnPassword } from "./actions";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password-rules";

/** Change your own password (audit S5). */
export function PasswordPanel() {
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const input = "w-full rounded-md border border-zinc-300 px-3 py-2 text-sm";

  if (!open) {
    return (
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="font-semibold text-zinc-900">Password</div>
          <div className="text-sm text-zinc-500">{done ? "Changed. Other devices signed in to this login have been signed out." : "Change the password you sign in with."}</div>
        </div>
        <button type="button" className={buttonStyles("secondary", "sm")} onClick={() => { setOpen(true); setDone(false); }}>
          Change password
        </button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const result = await changeOwnPassword({ current, next, confirm });
          if (result.error) setError(result.error);
          else {
            setOpen(false);
            setDone(true);
            setCurrent("");
            setNext("");
            setConfirm("");
          }
        });
      }}
    >
      <div className="font-semibold text-zinc-900">Change password</div>
      {error && <p role="alert" className="rounded-lg bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger-soft-text)]">{error}</p>}
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-zinc-700">Current password</span>
        <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={input} required />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-zinc-700">New password</span>
        <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={input} minLength={MIN_PASSWORD_LENGTH} required />
        <span className="text-xs text-zinc-500">At least {MIN_PASSWORD_LENGTH} characters. Three or four words together is easy to type and hard to guess.</span>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-zinc-700">New password again</span>
        <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={input} required />
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonStyles("primary", "sm")}>
          {pending ? "Saving…" : "Save new password"}
        </button>
        <button type="button" className={buttonStyles("ghost", "sm")} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
