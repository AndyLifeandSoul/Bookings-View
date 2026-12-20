import Link from "next/link";
import { BookOpen } from "lucide-react";

/** Shared pieces for settings pages, so every page reads the same way. */

export const inputClass = "rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm";

/**
 * A settings page's heading: the page's name, one line on what it's for,
 * and a link to the matching guide article.
 */
export function SettingsHeader({ title, intro, help, children }: { title: string; intro: string; help?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div className="max-w-2xl">
        <h2 className="text-xl font-semibold tracking-tight text-zinc-900">{title}</h2>
        <p className="mt-1 text-sm text-zinc-500">{intro}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {help && (
          <Link
            href={`/help/${help}`}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
          >
            <BookOpen className="h-3.5 w-3.5" strokeWidth={2.25} />
            How this works
          </Link>
        )}
      </div>
    </div>
  );
}

/** A white panel holding one group of fields. */
export function Block({ title, note, wide, children }: { title: string; note?: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <section className={`${wide ? "2xl:col-span-2 " : ""}flex min-w-0 flex-col gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 [box-shadow:var(--shadow-sm)]`}>
      <div>
        <h3 className="text-sm font-semibold text-zinc-900">{title}</h3>
        {note && <p className="mt-0.5 text-sm text-zinc-500">{note}</p>}
      </div>
      {children}
    </section>
  );
}

/** A labelled field, with an optional short line under it. */
export function Field({ label, note, children }: { label: string; note?: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-sm font-medium text-zinc-800">{label}</span>
      {children}
      {note && <span className="text-xs text-zinc-500">{note}</span>}
    </label>
  );
}

/** A tick box with a label, and an optional short line under the label. */
export function Toggle({ name, label, note, defaultChecked }: { name: string; label: string; note?: string; defaultChecked: boolean }) {
  return (
    <label className="flex items-start gap-2.5">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 h-4 w-4 rounded border-zinc-300" />
      <span className="flex flex-col">
        <span className="text-sm font-medium text-zinc-800">{label}</span>
        {note && <span className="text-xs text-zinc-500">{note}</span>}
      </span>
    </label>
  );
}

/** The save bar pinned to the bottom of a settings form. */
export function SaveBar({ children }: { children: React.ReactNode }) {
  return <div className="sticky bottom-0 z-10 flex items-center justify-end gap-3 border-t border-zinc-200 bg-white/90 py-3 backdrop-blur 2xl:col-span-2">{children}</div>;
}

/** A settings form's body: one column, two side by side on wide screens. */
export const formGrid = "grid items-start gap-5 2xl:grid-cols-2";

/** Tabs across the top of a tile that holds two pages, like Tables and Floor plan. */
export function SubTabs({ items, active }: { items: { href: string; label: string }[]; active: string }) {
  return (
    <div className="mb-6 flex gap-1 border-b border-zinc-200">
      {items.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
            t.href === active ? "border-[var(--accent)] text-zinc-900" : "border-transparent text-zinc-500 hover:text-zinc-800"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}
