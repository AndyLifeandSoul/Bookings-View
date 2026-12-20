"use client";

import { useActionState, useEffect } from "react";
import { startVenuePaymentTest } from "../../payment-actions";

/** Opens the £1 test payment in a new tab, so HQ stays on this page to check it after. */
export function TestPaymentButton({ venueId, label }: { venueId: string; label: string }) {
  const [state, action, pending] = useActionState(startVenuePaymentTest, undefined);
  useEffect(() => {
    if (state?.checkoutUrl) window.open(state.checkoutUrl, "_blank", "noopener");
  }, [state]);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="venueId" value={venueId} />
      <button type="submit" disabled={pending} className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-800 disabled:opacity-50">
        {pending ? "Opening..." : label}
      </button>
      {state?.error && <span className="text-sm text-[var(--danger)]">{state.error}</span>}
      {state?.checkoutUrl && (
        <a href={state.checkoutUrl} target="_blank" rel="noreferrer" className="text-sm text-[var(--accent)] underline">
          Open the payment page
        </a>
      )}
    </form>
  );
}
