"use client";

import { useState, useTransition } from "react";
import { forgotPassword } from "./actions";

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, startTransition] = useTransition();

  if (sent) {
    return (
      <div className="text-sm text-zinc-600">
        <p className="font-medium text-zinc-900">Check your email</p>
        <p className="mt-2">If {email} has a staff login, a link to choose a new password is on its way. It runs out in an hour.</p>
        <p className="mt-2">Venue logins share one email, so ask whoever manages it, or an owner can reset it from Staff.</p>
      </div>
    );
  }
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          await forgotPassword(email);
          setSent(true);
        });
      }}
    >
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-zinc-700">Email</span>
        <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="rounded-md border border-zinc-300 px-3 py-2" />
      </label>
      <button type="submit" disabled={pending} className="rounded-md bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white disabled:bg-zinc-400">
        {pending ? "Sending…" : "Email me a link"}
      </button>
    </form>
  );
}
