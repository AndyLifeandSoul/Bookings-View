"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, CalendarClock, Megaphone, Pencil, Plus, Trash2 } from "lucide-react";
import { useStaffName } from "@/components/staff-name";
import { buttonStyles } from "@/components/ui/button";
import type { DayNotice } from "@/lib/staff/day-notices";
import { addDiaryNote, deleteDiaryNote, updateDiaryNote } from "./notes-actions";

export interface DiaryNoteView {
  id: string;
  text: string;
  /** "Sophie (DV8 Bar), 14:02" style line. */
  byLine: string;
}

/**
 * The strip across the top of the diary: what's been set up in Admin for
 * this date (special dates, booking types off, areas closed), then the
 * shift notes staff leave each other ("Live music tonight 6.30-9pm").
 * Notes can be added, changed and removed here; the Admin items link to
 * where they're set (for logins that can open Admin).
 */
export function DayPanel({
  venueId,
  venueSlug,
  dateStr,
  notices,
  notes,
  adminHref,
}: {
  venueId: string;
  venueSlug: string;
  dateStr: string;
  notices: DayNotice[];
  notes: DiaryNoteView[];
  /** Opening hours page in Admin, or null when this login can't open Admin. */
  adminHref: string | null;
}) {
  const router = useRouter();
  const staffName = useStaffName();
  const [isPending, startTransition] = useTransition();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function save(kind: "add" | "edit") {
    const text = (kind === "add" ? draft : editText).trim();
    if (!text) return;
    const actedBy = await staffName.ask();
    if (actedBy === null) return;
    setError(null);
    startTransition(async () => {
      const result =
        kind === "add"
          ? await addDiaryNote({ venueId, venueSlug, dateStr, text, actedBy })
          : await updateDiaryNote({ venueId, venueSlug, noteId: editingId!, text, actedBy });
      if (!result.ok) {
        setError(result.error ?? "That didn't save. Try again.");
        return;
      }
      if (kind === "add") {
        setDraft("");
        setAdding(false);
      } else {
        setEditingId(null);
      }
      router.refresh();
    });
  }

  function remove(noteId: string) {
    if (!window.confirm("Remove this note for everyone?")) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteDiaryNote({ venueId, venueSlug, noteId });
      if (!result.ok) setError(result.error ?? "That didn't remove. Try again.");
      else router.refresh();
    });
  }

  return (
    <div className="mt-4 rounded-2xl border border-zinc-200/80 bg-white px-4 py-3 [box-shadow:var(--shadow-sm)]">
      {notices.length > 0 && (
        <ul className="mb-3 flex flex-col gap-1.5 border-b border-zinc-100 pb-3">
          {notices.map((n, i) => {
            const stop = n.kind === "closed" || n.kind === "block" || n.kind === "type-closed" || n.kind === "area-closed";
            const Icon = stop ? Ban : CalendarClock;
            return (
              <li key={i} className="flex items-start gap-2 text-sm">
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${stop ? "text-rose-600" : "text-amber-600"}`} strokeWidth={2.25} />
                <span className="min-w-0">
                  <span className="font-semibold text-zinc-900">{n.title}</span>
                  {n.note && <span className="text-zinc-600">: {n.note}</span>}
                </span>
              </li>
            );
          })}
          <li className="pl-6 text-xs text-zinc-500">
            Set in Admin under special dates. Staff can still add bookings by hand, so check before seating new arrivals in these times.
            {adminHref && (
              <>
                {" "}
                <a href={adminHref} className="font-medium text-[var(--accent)] underline underline-offset-2">
                  Change
                </a>
              </>
            )}
          </li>
        </ul>
      )}

      <div className="flex items-start gap-2">
        <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={2.25} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-900">Shift notes</h2>
            {!adding && (
              <button type="button" onClick={() => setAdding(true)} className={buttonStyles("ghost", "sm")}>
                <Plus className="h-3.5 w-3.5" strokeWidth={2.25} />
                Add note
              </button>
            )}
          </div>

          {notes.length === 0 && !adding && <p className="text-sm text-zinc-500">Nothing yet. Add live music, events, staffing or anything the team should know today.</p>}

          {notes.length > 0 && (
            <ul className="mt-1 flex flex-col gap-2">
              {notes.map((n) =>
                editingId === n.id ? (
                  <li key={n.id}>
                    <NoteEditor value={editText} onChange={setEditText} onSave={() => save("edit")} onCancel={() => setEditingId(null)} busy={isPending} saveLabel="Save" />
                  </li>
                ) : (
                  <li key={n.id} className="group flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="whitespace-pre-line break-words text-[15px] font-medium text-zinc-900">{n.text}</p>
                      <p className="text-xs text-zinc-500">{n.byLine}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(n.id);
                        setEditText(n.text);
                      }}
                      aria-label="Change this note"
                      className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                    >
                      <Pencil className="h-3.5 w-3.5" strokeWidth={2.25} />
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(n.id)}
                      disabled={isPending}
                      aria-label="Remove this note"
                      className="rounded-md p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={2.25} />
                    </button>
                  </li>
                ),
              )}
            </ul>
          )}

          {adding && (
            <div className="mt-2">
              <NoteEditor
                value={draft}
                onChange={setDraft}
                onSave={() => save("add")}
                onCancel={() => {
                  setAdding(false);
                  setDraft("");
                }}
                busy={isPending}
                saveLabel="Add note"
                placeholder="Live music tonight 6.30-9pm"
              />
            </div>
          )}
          {error && <p className="mt-2 text-sm text-rose-600">{error}</p>}
        </div>
      </div>
    </div>
  );
}

function NoteEditor({
  value,
  onChange,
  onSave,
  onCancel,
  busy,
  saveLabel,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  onSave: () => void;
  onCancel: () => void;
  busy: boolean;
  saveLabel: string;
  placeholder?: string;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
      className="flex flex-col gap-2 sm:flex-row sm:items-start"
    >
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            onSave();
          }
          if (e.key === "Escape") onCancel();
        }}
        rows={1}
        maxLength={500}
        autoFocus
        placeholder={placeholder}
        aria-label="Shift note"
        className="min-h-[38px] w-full flex-1 resize-y rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900"
      />
      <div className="flex gap-2">
        <button type="submit" disabled={busy || !value.trim()} className={buttonStyles("primary", "sm")}>
          {saveLabel}
        </button>
        <button type="button" onClick={onCancel} className={buttonStyles("ghost", "sm")}>
          Cancel
        </button>
      </div>
    </form>
  );
}
