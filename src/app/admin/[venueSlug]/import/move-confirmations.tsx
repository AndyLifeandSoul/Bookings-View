"use client";

import { useEffect, useRef, useState } from "react";
import { buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { countMoveConfirmations, previewMoveConfirmation, sendMoveConfirmationsBatch } from "./actions";

/**
 * Sends the "moved to our new system" confirmation to every upcoming
 * booking brought across from DesignMyNight that hasn't had one, a few at a
 * time with progress, so guests have a confirmation from BookMeIn to reply
 * to before DesignMyNight closes.
 */
export function MoveConfirmations({ venueSlug, venueName, refreshKey }: { venueSlug: string; venueName: string; refreshKey: number }) {
  const [count, setCount] = useState<number | null>(null);
  const [noMailbox, setNoMailbox] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null);
  const stop = useRef(false);

  useEffect(() => {
    let live = true;
    countMoveConfirmations(venueSlug).then((r) => {
      if (!live) return;
      setCount(r.count);
      setNoMailbox(r.noMailbox);
    });
    return () => {
      live = false;
    };
  }, [venueSlug, refreshKey]);

  async function sendAll() {
    if (!window.confirm(`Email ${count} guest${count === 1 ? "" : "s"} a new confirmation from ${venueName}? Each guest only ever gets one.`)) return;
    stop.current = false;
    setSending(true);
    setError(null);
    let skip = [...failed];
    let total = sent;
    try {
      for (;;) {
        const r = await sendMoveConfirmationsBatch(venueSlug, skip);
        if ("error" in r) {
          setError(r.error);
          break;
        }
        total += r.sent;
        skip = [...skip, ...r.failedIds];
        setSent(total);
        setFailed(skip);
        setRemaining(r.remaining);
        if (r.remaining === 0 || stop.current || (r.sent === 0 && r.failedIds.length === 0)) break;
      }
    } catch {
      setError("Sending stopped part way. Press the button again to carry on; nobody gets two.");
    } finally {
      setSending(false);
      const r = await countMoveConfirmations(venueSlug);
      setCount(r.count);
    }
  }

  if (count === null) return null;
  if (count === 0 && sent === 0) {
    return (
      <Card className="p-5 text-sm text-zinc-600">
        <span className="font-semibold text-zinc-900">New confirmations:</span> every upcoming booking brought across from your old system has had its new confirmation email.
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-3 p-5">
      <div>
        <div className="text-base font-semibold text-zinc-900">Email moved bookings a new confirmation</div>
        <p className="mt-1 text-sm text-zinc-600">
          Upcoming bookings brought across from your old system get a confirmation from {venueName}&apos;s own email, so guests have something from the new system to reply to when they want to change their booking. Replies land on the booking in Book Me In. Open enquiries get a &quot;we&apos;ve got your enquiry&quot; email instead. Each guest only ever gets one, and bookings without an email address are left out.
        </p>
      </div>
      {noMailbox && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{venueName} has no email address set in Venue details, so nothing can be sent yet.</p>}
      {(sending || sent > 0 || failed.length > 0) && (
        <p className="text-sm text-zinc-800" role="status">
          {sending ? "Sending… " : ""}
          {sent} sent{remaining != null && remaining > 0 ? `, ${remaining} to go` : ""}
          {failed.length > 0 ? `, ${failed.length} couldn't be sent (check the venue's email connection, then press again)` : ""}.
          {sending && " Keep this page open: it sends about 25 a minute."}
        </p>
      )}
      {error && <p className="text-sm text-[var(--danger-soft-text)]">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {!sending ? (
          <button type="button" disabled={noMailbox || count === 0} onClick={sendAll} className={buttonStyles("primary", "sm")}>
            {count === 0 ? "All sent" : `Send ${count} confirmation${count === 1 ? "" : "s"}`}
          </button>
        ) : (
          <button type="button" onClick={() => (stop.current = true)} className={buttonStyles("secondary", "sm")}>
            Pause after this batch
          </button>
        )}
        <button
          type="button"
          className={buttonStyles("ghost", "sm")}
          onClick={async () => {
            const r = await previewMoveConfirmation(venueSlug);
            if ("error" in r) setError(r.error);
            else setPreview(r);
          }}
        >
          See the email
        </button>
      </div>
      {preview && (
        <div className="rounded-xl border border-zinc-200">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-100 px-3 py-2 text-sm">
            <span className="min-w-0 truncate text-zinc-700">
              <span className="text-zinc-500">Subject:</span> {preview.subject}
            </span>
            <button type="button" onClick={() => setPreview(null)} className="text-zinc-500 hover:text-zinc-800">
              Close
            </button>
          </div>
          <iframe title="Email preview" sandbox="" srcDoc={preview.html} className="h-[34rem] w-full rounded-b-xl bg-white" />
        </div>
      )}
    </Card>
  );
}
