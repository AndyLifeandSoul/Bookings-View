"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

/**
 * "Who's making this change?" for shared venue logins (audit S4).
 *
 * A venue login (STAFF role) is used by everyone on shift, so every change
 * to a booking asks for the person's name first, and the booking history
 * records it ("Sophie (Arriba bar)"). It asks every time rather than
 * remembering, because the laptop changes hands mid-shift; names used on
 * this device recently are offered as one-tap buttons so it stays quick.
 *
 * Owner and manager logins are personal, so for them `ask()` resolves
 * straight away with an empty string and nothing is shown.
 */

interface StaffNameApi {
  required: boolean;
  /** Resolves with the name, or null if they cancelled. */
  ask: () => Promise<string | null>;
}

const StaffNameContext = createContext<StaffNameApi>({ required: false, ask: async () => "" });

export function useStaffName(): StaffNameApi {
  return useContext(StaffNameContext);
}

const RECENT_KEY = "bmi-recent-staff-names";
const RECENT_MAX = 8;

function readRecent(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? list.filter((n): n is string => typeof n === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

function rememberName(name: string) {
  try {
    const next = [name, ...readRecent().filter((n) => n.toLowerCase() !== name.toLowerCase())].slice(0, RECENT_MAX);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Private browsing or storage blocked: the prompt still works, just without suggestions.
  }
}

export function StaffNameProvider({ required, venueLabel, children }: { required: boolean; venueLabel: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const resolver = useRef<((name: string | null) => void) | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const ask = useCallback((): Promise<string | null> => {
    if (!required) return Promise.resolve("");
    resolver.current?.(null);
    setRecent(readRecent());
    setValue("");
    setOpen(true);
    return new Promise((resolve) => {
      resolver.current = resolve;
    });
  }, [required]);

  const finish = useCallback((name: string | null) => {
    const clean = name?.replace(/\s+/g, " ").trim().slice(0, 40) ?? null;
    if (clean) rememberName(clean);
    resolver.current?.(clean || null);
    resolver.current = null;
    setOpen(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish(null);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, finish]);

  return (
    <StaffNameContext.Provider value={{ required, ask }}>
      {children}
      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center bg-black/40 p-4 sm:items-center"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) finish(null);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="staff-name-title"
            className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl"
            onSubmit={(e) => {
              e.preventDefault();
              if (value.trim()) finish(value);
            }}
          >
            <h2 id="staff-name-title" className="text-base font-semibold text-zinc-900">
              Your name
            </h2>
            <p className="mt-1 text-sm text-zinc-500">So the booking history shows who made this change on the {venueLabel} login.</p>
            {recent.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {recent.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => finish(name)}
                    className="rounded-full border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-800 hover:border-zinc-400 hover:bg-zinc-50"
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
            <input
              ref={inputRef}
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              maxLength={40}
              autoComplete="off"
              placeholder={recent.length > 0 ? "Or type your name" : "First name"}
              aria-label="Your name"
              className="mt-4 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => finish(null)} className="rounded-md px-3 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100">
                Cancel
              </button>
              <button
                type="submit"
                disabled={!value.trim()}
                className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-zinc-300"
              >
                Continue
              </button>
            </div>
          </form>
        </div>
      )}
    </StaffNameContext.Provider>
  );
}
