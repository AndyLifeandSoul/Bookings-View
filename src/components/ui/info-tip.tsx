"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Info } from "lucide-react";

/**
 * A small (i) next to a field label that shows a short explanation on
 * hover, focus or tap. Admin pages keep only the explanations people need
 * (what a blank field means, a format rule, a knock-on effect) and keep
 * them out of sight until asked for, so the forms stay clean.
 *
 * The bubble is drawn in a portal with fixed positioning, so a card with
 * overflow hidden around the field can't cut it off.
 *
 * It is a span with a button role rather than a real <button>: a tip often
 * sits inside a <label>, and a label passes clicks to the first button or
 * field inside it. A real button there swallowed every click on the label,
 * so the file picker on Import Bookings never opened and clicking a
 * checkbox's text never ticked it.
 */
export function InfoTip({ children, label = "More about this" }: { children: React.ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; above: boolean } | null>(null);
  const button = useRef<HTMLSpanElement>(null);
  const pinned = useRef(false);
  const id = useId();

  function place() {
    const r = button.current?.getBoundingClientRect();
    if (!r) return;
    const width = Math.min(288, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left + r.width / 2 - width / 2, window.innerWidth - width - 12));
    const above = r.bottom + 140 > window.innerHeight && r.top > 160;
    setPos({ top: above ? r.top - 8 : r.bottom + 8, left, above });
  }

  function show() {
    place();
    setOpen(true);
  }
  function hide() {
    if (!pinned.current) setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e.type === "keydown" && (e as KeyboardEvent).key !== "Escape") return;
      if (e.type === "pointerdown" && button.current?.contains(e.target as Node)) return;
      pinned.current = false;
      setOpen(false);
    };
    const move = () => place();
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    window.addEventListener("scroll", move, true);
    window.addEventListener("resize", move);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
      window.removeEventListener("scroll", move, true);
      window.removeEventListener("resize", move);
    };
  }, [open]);

  return (
    <>
      <span
        ref={button}
        role="button"
        tabIndex={0}
        aria-label={label}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={() => {
          pinned.current = false;
          setOpen(false);
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          pinned.current = !pinned.current || !open;
          if (pinned.current) show();
          else setOpen(false);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          e.stopPropagation();
          pinned.current = !open;
          if (pinned.current) show();
          else setOpen(false);
        }}
        className="ml-1 inline-flex cursor-help h-4 w-4 shrink-0 translate-y-[-1px] items-center justify-center rounded-full align-middle text-zinc-400 transition-colors hover:text-[var(--accent)] focus-visible:text-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
      >
        <Info className="h-3.5 w-3.5" strokeWidth={2.25} />
      </span>
      {open &&
        pos &&
        createPortal(
          <span
            id={id}
            role="tooltip"
            style={{ top: pos.top, left: pos.left, width: Math.min(288, window.innerWidth - 24) }}
            className={`fixed z-[200] rounded-lg bg-zinc-900 px-3 py-2 text-xs font-normal leading-relaxed text-white shadow-lg ${pos.above ? "-translate-y-full" : ""}`}
          >
            {children}
          </span>,
          document.body,
        )}
    </>
  );
}
