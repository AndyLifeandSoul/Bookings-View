/**
 * One spreadsheet cell for a CSV export (audit H6). Quotes commas, quotes
 * and line breaks, and stops text that a guest typed from being run as a
 * formula when an owner opens the file in Excel or Sheets: anything that
 * starts with = + - @ or a tab/carriage return gets a leading apostrophe,
 * which spreadsheets show as plain text. Plain numbers (including negative
 * amounts like -12.50) are left alone.
 */
export function csvCell(value: unknown): string {
  let text = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
