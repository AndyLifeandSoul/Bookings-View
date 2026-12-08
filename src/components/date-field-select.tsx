import { DatePicker } from "@/components/date-picker";

/**
 * A date field for the forms whose actions read the date in parts: submits
 * `${name}-day`, `${name}-month` and `${name}-year`, composed back into
 * "YYYY-MM-DD" server-side. Now a calendar (see DatePicker); the name is
 * kept so the forms using it didn't need to change.
 */
export function DateFieldSelect({
  name,
  defaultValue,
  label,
  placeholder,
  clearable,
}: {
  name: string;
  defaultValue?: string;
  label?: string;
  placeholder?: string;
  clearable?: boolean;
}) {
  return <DatePicker partsName={name} defaultValue={defaultValue} label={label ?? "Date"} placeholder={placeholder} clearable={clearable} />;
}
