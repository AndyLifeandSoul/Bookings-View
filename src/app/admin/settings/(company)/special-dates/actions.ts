"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/client";
import { requireAdminSession } from "@/lib/admin/require-admin-session";
import { readSpecialDatesCsv } from "@/lib/import/special-dates-csv";
import { clock } from "@/lib/time/clock";
import { staffVenueIds } from "@/lib/staff/venue-access";

export interface PlannedRow {
  line: number;
  venue: string;
  dates: string;
  hours: string;
  note: string | null;
  outcome: "add" | "exists" | "problem";
  reason?: string;
}

type Plan = { error: string } | { rows: PlannedRow[]; adds: number };

function label(from: string, to: string): string {
  const f = (s: string) => new Date(`${s}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return from === to ? f(from) : `${f(from)} to ${f(to)}`;
}

/** Works out what the file would do, and does it when `apply` is true. Dates a venue already has a special date on are left alone. */
async function run(text: string, apply: boolean): Promise<Plan> {
  const session = await requireAdminSession();
  if (text.length > 500_000) return { error: "That file is too big." };
  const { rows, problems } = readSpecialDatesCsv(text);
  if (problems.length) return { error: problems.join(" ") };
  // "All venues" means every venue this login can use: all of them for an
  // owner, only their own for a manager.
  const scope = await staffVenueIds(session);
  const venues = await prisma.venue.findMany({ where: scope ? { id: { in: scope } } : {}, select: { id: true, slug: true, name: true } });
  const find = (t: string) => {
    const k = t.trim().toLowerCase();
    if (k === "all" || k === "all venues") return venues;
    const v = venues.find((x) => x.slug === k || x.name.toLowerCase() === k || x.name.toLowerCase().split(",")[0] === k);
    return v ? [v] : [];
  };

  const planned: PlannedRow[] = [];
  let adds = 0;
  for (const row of rows) {
    const hours = row.canBook ? `${clock(row.startTime)} to ${clock(row.endTime)}` : "Closed";
    if (row.problem) {
      planned.push({ line: row.line, venue: row.venueText, dates: row.dateFrom ?? "", hours, note: row.note, outcome: "problem", reason: row.problem });
      continue;
    }
    const targets = find(row.venueText);
    if (targets.length === 0) {
      planned.push({ line: row.line, venue: row.venueText, dates: label(row.dateFrom!, row.dateTo!), hours, note: row.note, outcome: "problem", reason: "No venue with that name" });
      continue;
    }
    const from = new Date(`${row.dateFrom}T00:00:00.000Z`);
    const to = new Date(`${row.dateTo}T00:00:00.000Z`);
    for (const v of targets) {
      const clash = await prisma.openingHoursOverride.findFirst({ where: { venueId: v.id, dateFrom: { lte: to }, dateTo: { gte: from } }, select: { id: true } });
      if (clash) {
        planned.push({ line: row.line, venue: v.name, dates: label(row.dateFrom!, row.dateTo!), hours, note: row.note, outcome: "exists", reason: "Already has a special date then" });
        continue;
      }
      if (apply) {
        await prisma.openingHoursOverride.create({
          data: { venueId: v.id, dateFrom: from, dateTo: to, canBook: row.canBook, mode: "OPEN", startTime: row.startTime, endTime: row.endTime, note: row.note },
        });
      }
      adds++;
      planned.push({ line: row.line, venue: v.name, dates: label(row.dateFrom!, row.dateTo!), hours, note: row.note, outcome: "add" });
    }
  }
  if (apply) for (const v of venues) revalidatePath(`/admin/${v.slug}/hours`);
  return { rows: planned, adds };
}

export async function previewSpecialDates(text: string): Promise<Plan> {
  return run(text, false);
}

export async function importSpecialDates(text: string): Promise<Plan> {
  return run(text, true);
}
