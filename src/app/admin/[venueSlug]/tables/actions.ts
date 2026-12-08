"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { requireAdminSession } from "@/lib/admin/require-admin-session";
import type { ActionResult } from "@/components/action-form";

/** venueId comes from a hidden form field (set from the page's route param), admin sessions are venue-independent, see requireAdminVenue(). */
async function resolveVenue(formData: FormData): Promise<{ id: string; slug: string } | { error: string }> {
  const venueId = String(formData.get("venueId") ?? "").trim();
  if (!venueId) return { error: "Missing venue." };
  const venue = await prisma.venue.findUnique({ where: { id: venueId }, select: { id: true, slug: true } });
  if (!venue) return { error: "Unknown venue." };
  return venue;
}

// ---------------------------------------------------------------------------
// Areas
// ---------------------------------------------------------------------------

function parseAreaFields(formData: FormData): { name: string; priority: number } | { error: string } {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Area name is required." };
  const priorityRaw = Number(formData.get("priority") ?? 0);
  if (!Number.isFinite(priorityRaw)) return { error: "Priority must be a number." };
  return { name, priority: Math.trunc(priorityRaw) };
}

export async function createArea(formData: FormData): Promise<ActionResult> {
  await requireAdminSession();
  const venue = await resolveVenue(formData);
  if ("error" in venue) return venue;
  const parsed = parseAreaFields(formData);
  if ("error" in parsed) return parsed;

  const existing = await prisma.area.findUnique({ where: { venueId_name: { venueId: venue.id, name: parsed.name } } });
  if (existing) return { error: `An area called "${parsed.name}" already exists for this venue.` };

  // New areas go last; fill order is set by dragging (see reorderAreas), not
  // a typed priority, so a create just appends past the current highest.
  const max = await prisma.area.aggregate({ where: { venueId: venue.id }, _max: { priority: true } });
  const priority = (max._max.priority ?? -1) + 1;

  await prisma.area.create({ data: { venueId: venue.id, name: parsed.name, priority } });
  revalidatePath(`/admin/${venue.slug}/tables`);
}

export async function updateArea(formData: FormData): Promise<ActionResult> {
  await requireAdminSession();
  const venue = await resolveVenue(formData);
  if ("error" in venue) return venue;
  const id = String(formData.get("id") ?? "");
  const parsed = parseAreaFields(formData);
  if ("error" in parsed) return parsed;

  const existing = await prisma.area.findUnique({ where: { venueId_name: { venueId: venue.id, name: parsed.name } } });
  if (existing && existing.id !== id) {
    return { error: `An area called "${parsed.name}" already exists for this venue.` };
  }

  const result = await prisma.area.updateMany({ where: { id, venueId: venue.id }, data: { name: parsed.name } });
  if (result.count === 0) return { error: "Area not found for this venue." };
  revalidatePath(`/admin/${venue.slug}/tables`);
}

/**
 * Bulk activate/deactivate every table in one area - Andy: DV8's outside
 * tables don't need to be bookable over winter, but come back every
 * spring, so this needs to be a one-click toggle rather than editing each
 * table individually. Deliberately just a bulk version of Table.active
 * (see deleteTable's doc comment for what that field already does): the
 * tables themselves, any area/booking-type configuration, and any
 * bookings already made against them are all untouched, they just stop
 * being offered for new bookings and drop off the staff diary grid
 * (which already only lists active tables) until switched back on.
 */
export async function setAreaTablesActive(formData: FormData): Promise<ActionResult> {
  await requireAdminSession();
  const venue = await resolveVenue(formData);
  if ("error" in venue) return venue;
  const areaId = String(formData.get("areaId") ?? "").trim();
  if (!areaId) return { error: "Missing area." };
  const active = formData.get("active") === "true";

  const area = await prisma.area.findFirst({ where: { id: areaId, venueId: venue.id }, select: { id: true, name: true } });
  if (!area) return { error: "Area not found for this venue." };

  const result = await prisma.table.updateMany({ where: { areaId, venueId: venue.id }, data: { active } });
  revalidatePath(`/admin/${venue.slug}/tables`);
  if (result.count === 0) return { error: `No tables in "${area.name}" needed updating.` };
}

export async function deleteArea(formData: FormData): Promise<ActionResult> {
  await requireAdminSession();
  const venue = await resolveVenue(formData);
  if ("error" in venue) return venue;
  const id = String(formData.get("id") ?? "");

  // Table.areaId is ON DELETE SET NULL (schema.prisma), any tables in this
  // area just become unassigned, never blocked or cascade-deleted, so this
  // is always safe.
  await prisma.area.deleteMany({ where: { id, venueId: venue.id } });
  revalidatePath(`/admin/${venue.slug}/tables`);
}

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

interface ParsedTableFields {
  label: string;
  minCovers: number;
  maxCovers: number;
  areaId: string | null;
  sortOrder: number;
  active: boolean;
}

async function parseTableFields(
  formData: FormData,
  venueId: string,
): Promise<ParsedTableFields | { error: string }> {
  const label = String(formData.get("label") ?? "").trim();
  if (!label) return { error: "Table label is required." };

  const minCovers = Number(formData.get("minCovers"));
  const maxCovers = Number(formData.get("maxCovers"));
  if (!Number.isFinite(minCovers) || !Number.isFinite(maxCovers) || minCovers < 1 || maxCovers < minCovers) {
    return { error: "Covers range is invalid: max must be at least min, and min at least 1." };
  }

  const areaIdRaw = String(formData.get("areaId") ?? "").trim();
  let areaId: string | null = null;
  if (areaIdRaw) {
    const area = await prisma.area.findFirst({ where: { id: areaIdRaw, venueId }, select: { id: true } });
    if (!area) return { error: "That area doesn't belong to this venue." };
    areaId = area.id;
  }

  const sortOrderRaw = Number(formData.get("sortOrder") ?? 0);
  const sortOrder = Number.isFinite(sortOrderRaw) ? Math.trunc(sortOrderRaw) : 0;
  const active = formData.get("active") === "on";

  return { label, minCovers: Math.trunc(minCovers), maxCovers: Math.trunc(maxCovers), areaId, sortOrder, active };
}

export async function createTable(formData: FormData): Promise<ActionResult> {
  await requireAdminSession();
  const venue = await resolveVenue(formData);
  if ("error" in venue) return venue;
  const parsed = await parseTableFields(formData, venue.id);
  if ("error" in parsed) return parsed;

  const existing = await prisma.table.findUnique({ where: { venueId_label: { venueId: venue.id, label: parsed.label } } });
  if (existing) return { error: `A table labelled "${parsed.label}" already exists for this venue.` };

  await prisma.table.create({ data: { venueId: venue.id, ...parsed } });
  revalidatePath(`/admin/${venue.slug}/tables`);
  redirect(`/admin/${venue.slug}/tables`);
}

export async function updateTable(formData: FormData): Promise<ActionResult> {
  await requireAdminSession();
  const venue = await resolveVenue(formData);
  if ("error" in venue) return venue;
  const id = String(formData.get("id") ?? "");
  const parsed = await parseTableFields(formData, venue.id);
  if ("error" in parsed) return parsed;

  const existing = await prisma.table.findUnique({ where: { venueId_label: { venueId: venue.id, label: parsed.label } } });
  if (existing && existing.id !== id) {
    return { error: `A table labelled "${parsed.label}" already exists for this venue.` };
  }

  const result = await prisma.table.updateMany({ where: { id, venueId: venue.id }, data: parsed });
  if (result.count === 0) return { error: "Table not found for this venue." };
  revalidatePath(`/admin/${venue.slug}/tables`);
  redirect(`/admin/${venue.slug}/tables`);
}

export async function deleteTable(formData: FormData): Promise<ActionResult> {
  await requireAdminSession();
  const venue = await resolveVenue(formData);
  if ("error" in venue) return venue;
  const id = String(formData.get("id") ?? "");

  const table = await prisma.table.findFirst({ where: { id, venueId: venue.id }, select: { label: true } });
  if (!table) return { error: "Table not found for this venue." };

  // BookingTable.tableId is ON DELETE RESTRICT (schema.prisma), a table
  // that's ever been assigned to a real booking can't be hard-deleted, so
  // deactivate instead, matching the same pattern used for booking types
  // and menus once real records reference them.
  const bookingCount = await prisma.bookingTable.count({ where: { tableId: id } });
  if (bookingCount > 0) {
    await prisma.table.updateMany({ where: { id, venueId: venue.id }, data: { active: false } });
    revalidatePath(`/admin/${venue.slug}/tables`);
    return {
      error: `"${table.label}" has ${bookingCount} booking(s) against it, so it can't be deleted, deactivated instead.`,
    };
  }

  await prisma.table.deleteMany({ where: { id, venueId: venue.id } });
  revalidatePath(`/admin/${venue.slug}/tables`);
}

// ---------------------------------------------------------------------------
// Table links (physical adjacency, for combining tables / spacing)
// ---------------------------------------------------------------------------

export async function createTableLink(formData: FormData): Promise<ActionResult> {
  await requireAdminSession();
  const venue = await resolveVenue(formData);
  if ("error" in venue) return venue;

  const ids = [...new Set(formData.getAll("tableIds").map((v) => String(v).trim()).filter(Boolean))];
  if (ids.length < 2) return { error: "Pick at least two tables to link together." };

  const count = await prisma.table.count({ where: { id: { in: ids }, venueId: venue.id } });
  if (count !== ids.length) return { error: "All tables must belong to this venue." };

  // TableLink is an unordered pair, stored once (see schema.prisma). Linking
  // a group means every table in it can combine with every other, so create
  // a link for each pair in the selected set, stored in a canonical (sorted)
  // order so A-B and B-A can't both exist. Skip any pair already linked in
  // either direction, which is what lets you add a table to an existing
  // group by re-selecting the whole group.
  const existing = await prisma.tableLink.findMany({
    where: { tableAId: { in: ids }, tableBId: { in: ids } },
    select: { tableAId: true, tableBId: true },
  });
  const have = new Set(existing.map((l) => [l.tableAId, l.tableBId].sort().join("|")));

  const toCreate: { tableAId: string; tableBId: string }[] = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const [a, b] = [ids[i], ids[j]].sort();
      const key = `${a}|${b}`;
      if (!have.has(key)) {
        have.add(key);
        toCreate.push({ tableAId: a, tableBId: b });
      }
    }
  }

  if (toCreate.length === 0) return { error: "Those tables are already linked." };
  await prisma.tableLink.createMany({ data: toCreate, skipDuplicates: true });
  revalidatePath(`/admin/${venue.slug}/tables`);
}

/**
 * Removes every link within a group of tables (all the pairwise links whose
 * both ends are in the selected set), so "unlink" on a group of four clears
 * the whole group in one action rather than pair by pair.
 */
export async function unlinkTableGroup(formData: FormData): Promise<ActionResult> {
  await requireAdminSession();
  const venue = await resolveVenue(formData);
  if ("error" in venue) return venue;

  const ids = [...new Set(formData.getAll("tableIds").map((v) => String(v).trim()).filter(Boolean))];
  if (ids.length < 2) return { error: "Nothing to unlink." };

  await prisma.tableLink.deleteMany({
    where: { tableA: { venueId: venue.id }, tableAId: { in: ids }, tableBId: { in: ids } },
  });
  revalidatePath(`/admin/${venue.slug}/tables`);
}

export async function deleteTableLink(formData: FormData): Promise<ActionResult> {
  await requireAdminSession();
  const venue = await resolveVenue(formData);
  if ("error" in venue) return venue;
  const id = String(formData.get("id") ?? "");

  // Scope the delete through a venue-owned table rather than trusting the
  // link id alone, so a link can't be removed by guessing an id belonging
  // to another venue.
  const link = await prisma.tableLink.findFirst({
    where: { id, tableA: { venueId: venue.id } },
    select: { id: true },
  });
  if (!link) return { error: "Link not found for this venue." };

  await prisma.tableLink.delete({ where: { id } });
  revalidatePath(`/admin/${venue.slug}/tables`);
}

// ---------------------------------------------------------------------------
// Area closures
// ---------------------------------------------------------------------------

/**
 * DateFieldSelect (components/date-field-select.tsx) submits a date as
 * three fields, `${name}-day`/`${name}-month`/`${name}-year`, same
 * component and same reason as the hours admin form's identical helper
 * (see that file's doc comment) - not shared between the two since it's a
 * few lines either way and these two admin sections don't otherwise
 * import from each other.
 */
function composeDate(formData: FormData, name: string): string {
  const day = String(formData.get(`${name}-day`) ?? "").trim();
  const month = String(formData.get(`${name}-month`) ?? "").trim();
  const year = String(formData.get(`${name}-year`) ?? "").trim();
  if (!day || !month || !year) return "";
  return `${year}-${month}-${day}`;
}

export async function addAreaClosure(formData: FormData): Promise<ActionResult> {
  await requireAdminSession();
  const venue = await resolveVenue(formData);
  if ("error" in venue) return venue;

  const areaId = String(formData.get("areaId") ?? "").trim();
  const area = await prisma.area.findFirst({ where: { id: areaId, venueId: venue.id }, select: { id: true } });
  if (!area) return { error: "Pick an area that belongs to this venue." };

  const dateFromStr = composeDate(formData, "dateFrom");
  // A blank "until" means a single day, as on special dates.
  const dateToStr = composeDate(formData, "dateTo") || composeDate(formData, "dateFrom");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateFromStr) || !/^\d{4}-\d{2}-\d{2}$/.test(dateToStr)) {
    return { error: "Choose a full start date and end date (day, month and year)." };
  }
  const dateFrom = new Date(`${dateFromStr}T00:00:00.000Z`);
  const dateTo = new Date(`${dateToStr}T00:00:00.000Z`);
  if (dateTo < dateFrom) {
    return { error: "End date must be on or after start date." };
  }

  const note = String(formData.get("note") ?? "").trim() || null;

  await prisma.areaClosure.create({ data: { areaId: area.id, dateFrom, dateTo, note } });
  revalidatePath(`/admin/${venue.slug}/tables`);
}

export async function deleteAreaClosure(formData: FormData): Promise<ActionResult> {
  await requireAdminSession();
  const venue = await resolveVenue(formData);
  if ("error" in venue) return venue;
  const id = String(formData.get("id") ?? "");

  // Scope the delete through a venue-owned area rather than trusting the
  // closure id alone, same pattern as deleteTableLink above.
  const closure = await prisma.areaClosure.findFirst({
    where: { id, area: { venueId: venue.id } },
    select: { id: true },
  });
  if (!closure) return { error: "Closure not found for this venue." };

  await prisma.areaClosure.delete({ where: { id } });
  revalidatePath(`/admin/${venue.slug}/tables`);
}

// ---------------------------------------------------------------------------
// Inline tables grid (bulk save + drag reorder)
// ---------------------------------------------------------------------------

export interface TableRowInput {
  /** Existing table id, or null for a new row added in the grid. */
  id: string | null;
  label: string;
  areaId: string | null;
  minCovers: number;
  maxCovers: number;
  active: boolean;
}

/**
 * Saves the whole tables grid in one go (DMN-style: edit every table
 * inline, one Save), instead of a separate edit page per table. Updates
 * existing rows, creates new ones, and sets each table's sortOrder to its
 * position in the grid so drag-reorder persists. Deletion is handled
 * separately by the per-row remove (deleteTable), so a row simply missing
 * from this list is never auto-deleted. Called directly from the client,
 * so it takes plain args.
 */
export async function saveTables(venueId: string, rows: TableRowInput[]): Promise<ActionResult> {
  await requireAdminSession();
  const venue = await prisma.venue.findUnique({ where: { id: venueId }, select: { id: true, slug: true } });
  if (!venue) return { error: "Unknown venue." };

  // Basic validation up front, so nothing is written if any row is invalid.
  const seenLabels = new Set<string>();
  for (const row of rows) {
    const label = row.label.trim();
    if (!label) return { error: "Every table needs a label." };
    const key = label.toLowerCase();
    if (seenLabels.has(key)) return { error: `More than one table is labelled "${label}".` };
    seenLabels.add(key);
    if (!Number.isFinite(row.minCovers) || !Number.isFinite(row.maxCovers) || row.minCovers < 1 || row.maxCovers < row.minCovers) {
      return { error: `"${label}" has an invalid covers range (max must be at least min, min at least 1).` };
    }
  }

  const validAreaIds = new Set(
    (await prisma.area.findMany({ where: { venueId: venue.id }, select: { id: true } })).map((a) => a.id),
  );

  await prisma.$transaction(
    rows.map((row, index) => {
      const data = {
        label: row.label.trim(),
        areaId: row.areaId && validAreaIds.has(row.areaId) ? row.areaId : null,
        minCovers: Math.trunc(row.minCovers),
        maxCovers: Math.trunc(row.maxCovers),
        active: row.active,
        sortOrder: index,
      };
      return row.id
        ? prisma.table.updateMany({ where: { id: row.id, venueId: venue.id }, data })
        : prisma.table.create({ data: { venueId: venue.id, ...data } });
    }),
  );

  revalidatePath(`/admin/${venue.slug}/tables`);
}

/**
 * Persists a new Area fill-order from the drag-to-reorder list (lower
 * priority number fills first, see Area.priority). Only areas belonging to
 * this venue are touched. Called directly from the client.
 */
export async function reorderAreas(venueId: string, orderedIds: string[]): Promise<void> {
  await requireAdminSession();
  const venue = await prisma.venue.findUnique({ where: { id: venueId }, select: { id: true, slug: true } });
  if (!venue) return;

  const owned = await prisma.area.findMany({ where: { venueId: venue.id }, select: { id: true } });
  const ownedIds = new Set(owned.map((a) => a.id));

  await prisma.$transaction(
    orderedIds
      .filter((id) => ownedIds.has(id))
      .map((id, index) => prisma.area.update({ where: { id }, data: { priority: index } })),
  );

  revalidatePath(`/admin/${venue.slug}/tables`);
}

/**
 * Plain-args table delete for the inline grid's per-row remove, mirroring
 * deleteTable's rule: a table ever assigned to a real booking is
 * deactivated rather than hard-deleted (BookingTable.tableId is ON DELETE
 * RESTRICT). Returns an ActionResult so the grid can surface that case.
 */
export async function removeTable(venueId: string, id: string): Promise<ActionResult> {
  await requireAdminSession();
  const venue = await prisma.venue.findUnique({ where: { id: venueId }, select: { id: true, slug: true } });
  if (!venue) return { error: "Unknown venue." };

  const table = await prisma.table.findFirst({ where: { id, venueId: venue.id }, select: { label: true } });
  if (!table) return { error: "Table not found for this venue." };

  const bookingCount = await prisma.bookingTable.count({ where: { tableId: id } });
  if (bookingCount > 0) {
    await prisma.table.updateMany({ where: { id, venueId: venue.id }, data: { active: false } });
    revalidatePath(`/admin/${venue.slug}/tables`);
    return { error: `"${table.label}" has ${bookingCount} booking(s) against it, so it was deactivated rather than deleted.` };
  }

  await prisma.table.deleteMany({ where: { id, venueId: venue.id } });
  revalidatePath(`/admin/${venue.slug}/tables`);
}

// Table combinations (explicit, overlapping sets of tables booked together)

/**
 * Creates a table combination from 2+ selected tables. Combinations may
 * overlap (T1+T2 and T1+T2+T3 can both exist); only an exact-duplicate set
 * is refused. The seating engine seats a party needing more than one table
 * only on a combination defined here.
 */
export async function createTableCombination(formData: FormData): Promise<ActionResult> {
  await requireAdminSession();
  const venue = await resolveVenue(formData);
  if ("error" in venue) return venue;

  const ids = [...new Set(formData.getAll("tableIds").map((v) => String(v).trim()).filter(Boolean))];
  if (ids.length < 2) return { error: "Pick at least two tables for a combination." };

  const count = await prisma.table.count({ where: { id: { in: ids }, venueId: venue.id } });
  if (count !== ids.length) return { error: "All tables must belong to this venue." };

  const existing = await prisma.tableCombination.findMany({
    where: { venueId: venue.id },
    select: { entries: { select: { tableId: true } } },
  });
  const wanted = [...ids].sort().join("|");
  if (existing.some((c) => c.entries.map((e) => e.tableId).sort().join("|") === wanted)) {
    return { error: "That exact combination already exists." };
  }

  await prisma.tableCombination.create({
    data: { venueId: venue.id, entries: { create: ids.map((tableId) => ({ tableId })) } },
  });
  revalidatePath(`/admin/${venue.slug}/tables`);
}

export async function deleteTableCombination(formData: FormData): Promise<ActionResult> {
  await requireAdminSession();
  const venue = await resolveVenue(formData);
  if ("error" in venue) return venue;
  const id = String(formData.get("id") ?? "");

  const combination = await prisma.tableCombination.findFirst({
    where: { id, venueId: venue.id },
    select: { id: true },
  });
  if (!combination) return { error: "Combination not found for this venue." };

  await prisma.tableCombination.delete({ where: { id } });
  revalidatePath(`/admin/${venue.slug}/tables`);
}
