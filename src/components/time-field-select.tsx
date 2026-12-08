"use client";

import { useState } from "react";
import { TimeBox } from "@/components/time-box";

/**
 * A time field for the forms whose actions read the time in parts: submits
 * `${name}-hour` and `${name}-minute` (a blank hour means "not entered").
 * Now one tidy box (see TimeBox); the name and props are kept so the forms
 * using it didn't need to change.
 */
export function TimeFieldSelect({
  name,
  defaultValue,
  optional,
  label,
  night,
}: {
  name: string;
  defaultValue?: string;
  optional?: boolean;
  label?: string;
  night?: boolean;
}) {
  const [value, setValue] = useState(defaultValue ?? "");
  const [h = "", m = "00"] = value ? value.split(":") : [];
  return (
    <>
      <TimeBox value={value} onChange={setValue} label={label ?? "Time"} optional={optional} night={night} />
      <input type="hidden" name={`${name}-hour`} value={h} />
      <input type="hidden" name={`${name}-minute`} value={value ? m : "00"} />
    </>
  );
}
