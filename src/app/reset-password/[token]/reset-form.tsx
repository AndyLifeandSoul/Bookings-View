"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { resetPassword } from "./actions";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password-rules";

export function ResetForm({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();
  const input = "rounded-md border border-zinc-300 px-3 py-2";

  if (done) {
    return (
      <div className="text-sm text-zinc-600">
        <p className="font-medium text-zinc-900">Password changed</p>
        <p className="mt-2">Anywhere else this login was signed in has been signed out.</p>
        <Link href="/login" className="mt-4 inline-block rounded-md bg-zinc-900 px-4 py-2.5 font-medium text-white">Sign in</Link>
      </div>
    );
  }
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const result = await resetPassword(token, password, confirm);
          if (result.error) setError(result.error);
          else setDone(true);
        });
      }}
    >
      {error && <p role="alert" className="rounded-lg bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger-soft-text)]">{error}</p>}
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-zinc-700">New password</span>
        <input type="password" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
        <span className="text-xs text-zinc-500">At least {MIN_PASSWORD_LENGTH} characters. Three or four words together works well.</span>
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-zinc-700">New password again</span>
        <input type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={input} />
      </label>
      <button type="submit" disabled={pending} className="rounded-md bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white disabled:bg-zinc-400">
        {pending ? "Saving…" : "Save new password"}
      </button>
    </form>
  );
}
