import { parseCsv } from "@/lib/import/bookings-csv";

/**
 * Special dates from a spreadsheet (audit D10): seasonal hours like the
 * Christmas list go in through the staff app, not code. One row per venue
 * and date range:
 *
 *   Venue, Date, Until, Opens, Closes, Note
 *   Black Bear Lodge, 2026-12-24, , , , Closed Christmas Eve
 *   all, 25/12/2026, 26/12/2026, , , Christmas
 *   dv8, 2026-12-18, , 12:00, 01:00, DJ from 8pm
 *
 * Venue is a venue's name or link name, or "all". Blank Opens and Closes
 * (or the word "closed") closes the venue for those dates. Dates can be
 * YYYY-MM-DD or DD/MM/YYYY.
 */
export interface SpecialDateRow {
  line: number;
  venueText: string;
  dateFrom: string | null;
  dateTo: string | null;
  canBook: boolean;
  startTime: string | null;
  endTime: string | null;
  note: string | null;
  problem: string | null;
}

export const SPECIAL_DATES_TEMPLATE = "Venue,Date,Until,Opens,Closes,Note\nall,2026-12-25,2026-12-26,,,Christmas: closed\nBlack Bear Lodge,2026-12-18,,12:00,01:00,DJ from 8pm\n";

function date(raw: string): string | null {
  const s = raw.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  let y: number, mo: number, d: number;
  if (m) [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(s))) [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3].length === 2 ? `20${m[3]}` : m[3])];
  else return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

function time(raw: string): string | null {
  const m = /^(\d{1,2})[:.]?(\d{2})$/.exec(raw.trim().replace(/\s*(am|pm)$/i, ""));
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  if (/pm$/i.test(raw.trim()) && h < 12) h += 12;
  if (/am$/i.test(raw.trim()) && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

export function readSpecialDatesCsv(text: string): { rows: SpecialDateRow[]; problems: string[] } {
  const table = parseCsv(text).filter((r) => r.some((c) => c.trim() !== ""));
  if (table.length < 2) return { rows: [], problems: ["The file has no dates in it."] };
  const header = table[0].map((h) => h.trim().toLowerCase().replace(/[^a-z]/g, ""));
  const col = (...names: string[]) => header.findIndex((h) => names.includes(h));
  const ix = { venue: col("venue", "site"), date: col("date", "from", "datefrom", "start"), to: col("until", "to", "dateto", "end"), opens: col("opens", "open", "opening", "openfrom"), closes: col("closes", "close", "closing", "openuntil"), note: col("note", "notes", "reason") };
  const problems: string[] = [];
  if (ix.venue < 0) problems.push("No Venue column.");
  if (ix.date < 0) problems.push("No Date column.");
  if (problems.length) return { rows: [], problems };
  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");

  const rows = table.slice(1).map((r, i): SpecialDateRow => {
    const dateFrom = date(get(r, ix.date));
    const toRaw = get(r, ix.to);
    const dateTo = toRaw ? date(toRaw) : dateFrom;
    const opensRaw = get(r, ix.opens);
    const closesRaw = get(r, ix.closes);
    const closed = (!opensRaw && !closesRaw) || /^closed$/i.test(opensRaw) || /^closed$/i.test(closesRaw);
    const startTime = closed ? null : time(opensRaw);
    const endTime = closed ? null : time(closesRaw);
    let problem: string | null = null;
    if (!get(r, ix.venue)) problem = "No venue";
    else if (!dateFrom) problem = `Date "${get(r, ix.date)}" not recognised`;
    else if (!dateTo) problem = `Until date "${toRaw}" not recognised`;
    else if (dateTo < dateFrom) problem = "Until is before the date";
    else if (!closed && (!startTime || !endTime)) problem = "Give both an opening and a closing time, or leave both blank for closed";
    return { line: i + 2, venueText: get(r, ix.venue), dateFrom, dateTo, canBook: !closed, startTime, endTime, note: get(r, ix.note).slice(0, 120) || null, problem };
  });
  return { rows, problems };
}
