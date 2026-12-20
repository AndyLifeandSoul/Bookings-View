"use client";

import { useEffect, useRef, useState } from "react";
import { ActionForm, type ActionResult } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { buttonStyles } from "@/components/ui/button";
import { lastPageShot } from "./page-shot";

const input = "rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm";

/**
 * The request form: what's wrong, the details, which venue, how urgent,
 * and the picture of the page they were on (ticked by default, easy to
 * leave out), or a screenshot of their own.
 */
export function ContactForm({
  action,
  venues,
  venueDefault,
  subject,
  article,
  topics,
  urgencies,
}: {
  action: (formData: FormData) => Promise<ActionResult>;
  venues: { slug: string; name: string }[];
  venueDefault: string;
  subject: string;
  article: string;
  topics: readonly { key: string; label: string }[];
  urgencies: readonly { key: string; label: string }[];
}) {
  const [shot, setShot] = useState<{ shot: string; path: string } | null>(null);
  const [useShot, setUseShot] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const s = lastPageShot();
    if (!s) return;
    const t = setTimeout(() => setShot(s), 0);
    return () => clearTimeout(t);
  }, []);

  // Puts the page picture into the hidden file field, so it goes with the form like any upload.
  useEffect(() => {
    const el = fileRef.current;
    if (!el) return;
    if (!shot || !useShot) {
      el.value = "";
      return;
    }
    fetch(shot.shot)
      .then((r) => r.blob())
      .then((b) => {
        const dt = new DataTransfer();
        dt.items.add(new File([b], "page.jpg", { type: "image/jpeg" }));
        el.files = dt.files;
      })
      .catch(() => {});
  }, [shot, useShot]);

  return (
    <ActionForm action={action} encType="multipart/form-data" className="flex flex-col gap-4">
      <input type="hidden" name="article" value={article} />
      <input type="hidden" name="page" value={shot?.path ?? ""} />
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-zinc-800">What&apos;s wrong</span>
        <input name="subject" required maxLength={140} defaultValue={subject} placeholder="Till 3 isn't showing tonight's bookings" className={input} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-zinc-800">Details</span>
        <textarea name="message" rows={5} required placeholder="What happened, what you expected, and which booking if it's about one." className={input} />
      </label>
      <div className="grid gap-4 sm:grid-cols-3">
        {venues.length > 1 ? (
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-zinc-800">Venue</span>
            <select name="venue" defaultValue={venueDefault} className={input}>
              <option value="">All venues</option>
              {venues.map((v) => (
                <option key={v.slug} value={v.slug}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <input type="hidden" name="venue" value={venueDefault} />
        )}
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-zinc-800">How urgent</span>
          <select name="urgency" defaultValue="TODAY" className={input}>
            {urgencies.map((u) => (
              <option key={u.key} value={u.key}>
                {u.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-zinc-800">It&apos;s about</span>
          <select name="topic" defaultValue={subject.startsWith("About") ? "QUESTION" : "PROBLEM"} className={input}>
            {topics.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {shot ? (
        <div className="flex items-start gap-3">
          <label className="flex items-center gap-2 text-sm text-zinc-700">
            <input type="checkbox" checked={useShot} onChange={(e) => setUseShot(e.target.checked)} className="h-4 w-4 rounded border-zinc-300" />
            Send a screenshot of the page you were on
          </label>
          {useShot && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={shot.shot} alt="The page you were on" className="h-16 rounded border border-zinc-200" />
          )}
          <input ref={fileRef} type="file" name="screenshot" className="hidden" />
        </div>
      ) : (
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-zinc-800">Screenshot (optional)</span>
          <input ref={fileRef} type="file" name="screenshot" accept="image/png,image/jpeg,image/webp" className="text-sm" />
        </label>
      )}
      <div>
        <SubmitButton label="Send to support" pendingLabel="Sending..." className={buttonStyles("primary", "md")} />
      </div>
    </ActionForm>
  );
}
