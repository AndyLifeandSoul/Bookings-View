"use client";

import { useState, useTransition } from "react";
import { buttonStyles } from "@/components/ui/button";
import { SPECIAL_DATES_TEMPLATE } from "@/lib/import/special-dates-csv";
import { importSpecialDates, previewSpecialDates, type PlannedRow } from "./actions";

export function SpecialDatesImport() {
  const [text, setText] = useState("");
  const [rows, setRows] = useState<PlannedRow[] | null>(null);
  const [adds, setAdds] = useState(0);
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function check(nextText: string) {
    setDone(null);
    setError(null);
    startTransition(async () => {
      const r = await previewSpecialDates(nextText);
      if ("error" in r) {
        setRows(null);
        setError(r.error);
      } else {
        setRows(r.rows);
        setAdds(r.adds);
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className={buttonStyles("secondary", "sm", "cursor-pointer")}>
          Choose a CSV file
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const t = await f.text();
              setText(t);
              check(t);
            }}
          />
        </label>
        <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(SPECIAL_DATES_TEMPLATE)}`} download="special-dates-template.csv" className="text-sm text-zinc-600 underline underline-offset-2">
          Download a template
        </a>
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={6}
        placeholder={SPECIAL_DATES_TEMPLATE}
        className="w-full rounded-md border border-zinc-300 px-3 py-2 font-mono text-xs"
      />
      <div>
        <button type="button" disabled={pending || !text.trim()} onClick={() => check(text)} className={buttonStyles("secondary", "sm")}>
          {pending ? "Checking…" : "Check"}
        </button>
      </div>
      {error && <p className="text-sm text-[var(--danger-soft-text)]">{error}</p>}
      {done != null && <p className="rounded-lg bg-[var(--success-soft)] px-3 py-2 text-sm text-[var(--success-soft-text)]">Added {done} special {done === 1 ? "date" : "dates"}. Each venue&apos;s Opening hours page shows them, and they can be edited or deleted there.</p>}
      {rows && done == null && (
        <>
          <div className="overflow-x-auto rounded-lg border border-zinc-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-zinc-50 text-xs text-zinc-500">
                <tr>
                  <th className="px-3 py-2">Line</th>
                  <th className="px-3 py-2">Venue</th>
                  <th className="px-3 py-2">Dates</th>
                  <th className="px-3 py-2">Hours</th>
                  <th className="px-3 py-2">Note</th>
                  <th className="px-3 py-2">What happens</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {rows.map((r, i) => (
                  <tr key={i} className={r.outcome === "add" ? "" : "text-zinc-500"}>
                    <td className="px-3 py-1.5 tabular-nums">{r.line}</td>
                    <td className="px-3 py-1.5">{r.venue}</td>
                    <td className="px-3 py-1.5">{r.dates}</td>
                    <td className="px-3 py-1.5">{r.hours}</td>
                    <td className="px-3 py-1.5">{r.note}</td>
                    <td className="px-3 py-1.5">{r.outcome === "add" ? "Will be added" : r.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <button
              type="button"
              disabled={pending || adds === 0}
              className={buttonStyles("primary", "sm")}
              onClick={() =>
                startTransition(async () => {
                  const r = await importSpecialDates(text);
                  if ("error" in r) setError(r.error);
                  else setDone(r.adds);
                })
              }
            >
              {adds === 0 ? "Nothing new to add" : `Add ${adds} special ${adds === 1 ? "date" : "dates"}`}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
