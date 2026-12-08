"use client";

import { useState } from "react";
import { TimeBox } from "@/components/time-box";

/**
 * A time field that submits one "HH:mm" value under `name` (or "" when
 * left blank), controlled through `value`/`onChange` or uncontrolled with
 * `defaultValue`. Now one tidy box (see TimeBox); the props are kept so
 * the forms using it didn't need to change. `minuteStep` is accepted for
 * those callers but the list is always every 15 minutes.
 */
export function TimeSelect({
  name,
  value,
  defaultValue,
  onChange,
  disabled = false,
  label,
  night = false,
  optional = true,
}: {
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (next: string) => void;
  disabled?: boolean;
  label: string;
  minuteStep?: number;
  night?: boolean;
  /** Offer a blank choice (default true, as before). */
  optional?: boolean;
}) {
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = value ?? inner;
  function set(next: string) {
    if (value === undefined) setInner(next);
    onChange?.(next);
  }
  return (
    <>
      <TimeBox value={current} onChange={set} label={label} disabled={disabled} night={night} optional={optional} />
      {name && <input type="hidden" name={name} value={current} disabled={disabled} />}
    </>
  );
}
