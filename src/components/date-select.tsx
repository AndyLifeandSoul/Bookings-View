"use client";

import { DatePicker } from "@/components/date-picker";

/**
 * A date field that submits one "YYYY-MM-DD" value under `name` ("" when
 * empty). Now a calendar (see DatePicker); the name and props are kept so
 * the forms using it didn't need to change.
 */
export function DateSelect({
  name,
  defaultValue,
  onChange,
  label,
  placeholder,
  clearable,
}: {
  name: string;
  defaultValue?: string;
  onChange?: (next: string) => void;
  label: string;
  placeholder?: string;
  clearable?: boolean;
}) {
  return <DatePicker name={name} defaultValue={defaultValue} onChange={onChange} label={label} placeholder={placeholder} clearable={clearable} />;
}
