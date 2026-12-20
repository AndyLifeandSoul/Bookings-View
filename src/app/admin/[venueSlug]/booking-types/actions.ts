"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { requireAdminSession } from "@/lib/admin/require-admin-session";
import { getBusinessType } from "@/lib/business/get-business-type";
import type { ActionResult } from "@/components/action-form";
import { Prisma, type DepositType, type TableFillMode } from "@/generated/prisma";
import { parsePartyDurationRules } from "@/lib/availability/party-duration";
import { adminVenueById } from "@/lib/admin/require-admin-venue";

/**
 * Booking types no longer ask staff for a slug (Andy: "why do we ask for
 * these") - it's auto-generated from the name. Slug is still the stable,
 * unique, URL-safe identifier the customer booking flow uses, so it's
 * generated once on create and never changed on rename (changing it would
 * break existing booking links).
 */
function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || "booking-type";
}

async function uniqueSlug(venueId: string, base: string): Promise<string> {
  const existing = await prisma.bookingType.findMany({
    where: { venueId, slug: { startsWith: base } },
    select: { slug: true },
  });
  const taken = new Set(existing.map((b) => b.slug));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) {
    const candidate = `${base}-${i}`;
    if (!taken.has(candidate)) return candidate;
  }
}
const DEPOSIT_TYPES: DepositType[] = ["NONE", "FIXED", "PER_HEAD"];
const TABLE_FILL_MODES: TableFillMode[] = ["PER_BOOKING", "WHOLE_AREA", "WHOLE_VENUE"];

interface ParsedFields {
  name: string;
  description: string | null;
  active: boolean;
  isPrivateHireType: boolean;
  bufferMinutes: number;
  sortOrder: number;
  minPartySize: number;
  maxPartySize: number;
  minDurationMinutes: number;
  maxDurationMinutes: number;
  durationStepMinutes: number;
  startTimeStepMinutes: number;
  /// Longer minimum stays for bigger groups (see party-duration.ts).
  partyDurationRules: Prisma.InputJsonValue | typeof Prisma.DbNull;
  depositType: DepositType;
  depositAmount: number | null;
  requiresPreOrder: boolean;
  preOrderPaymentRequired: boolean;
  preOrderMenuId: string | null;
  preOrderMinItemsPerPerson: number | null;
  preOrderMaxItemsPerPerson: number | null;
  enquiryThresholdPartySize: number | null;
  autoConfirmMinLeadMinutes: number | null;
  bookingCutoffDays: number | null;
  color: string | null;
  runsUntilClose: boolean;
  earliestBookingTime: string | null;
  latestBookingTime: string | null;
  availableDaysOfWeek: number[];
  tableFillMode: TableFillMode;
  minLeadMinutes: number | null;
  maxDaysAhead: number | null;
  maxCoversPerInterval: number | null;
  coversIntervalMinutes: number;
  minSpendPence: number | null;
  minSpendPerGuest: boolean;
  minSpendPrepaid: boolean;
  requiresAgeConfirmation: boolean;
  capacityMode: "TABLES" | "TICKETED";
  ticketCapacity: number | null;
  waitlistEnabled: boolean;
  openOnSpecialDates: boolean;
  preOrderDeadlineDays: number | null;
  isGroupParty: boolean;
  noShowFeePence: number | null;
  noShowFeePerGuest: boolean;
}

/** Blank = null; otherwise a whole number at least `min`, or an error message. */
function optionalInt(formData: FormData, name: string, min: number, label: string): number | null | { error: string } {
  const raw = String(formData.get(name) ?? "").trim();
  if (raw === "") return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min) return { error: `${label} must be a whole number of at least ${min}, or left blank.` };
  return n;
}

/** Blank = null; otherwise pounds to pence, more than zero. */
function optionalPence(formData: FormData, name: string, label: string): number | null | { error: string } {
  const raw = String(formData.get(name) ?? "").trim();
  if (raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return { error: `${label} must be more than £0, or left blank.` };
  return Math.round(n * 100);
}

function isErr(v: unknown): v is { error: string } {
  return typeof v === "object" && v !== null && "error" in v;
}

type ParseResult = { ok: true; fields: ParsedFields } | { ok: false; error: string };

/** venueId comes from a hidden form field (set from the page's route param), admin sessions are venue-independent, see requireAdminVenue(). */
async function resolveVenue(formData: FormData): Promise<{ id: string; slug: string } | { error: string }> {
  const venueId = String(formData.get("venueId") ?? "").trim();
  if (!venueId) return { error: "Missing venue." };
  const venue = await adminVenueById(venueId);
  if (!venue) return { error: "Unknown venue." };
  return venue;
}

/** Shared by create and update. Returns a discriminated union rather than throwing, see ActionForm's doc comment for why. */
function parseFields(formData: FormData): ParseResult {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { ok: false, error: "Name is required." };

  const description = String(formData.get("description") ?? "").trim() || null;
  const active = formData.get("active") === "on";
  const isPrivateHireType = formData.get("isPrivateHireType") === "on";

  const bufferMinutesRaw = String(formData.get("bufferMinutes") ?? "0").trim();
  const bufferMinutes = bufferMinutesRaw === "" ? 0 : Number(bufferMinutesRaw);
  if (!Number.isFinite(bufferMinutes) || bufferMinutes < 0) {
    return { ok: false, error: "Buffer between bookings must be zero or a positive number of minutes." };
  }
  const sortOrderRaw = Number(formData.get("sortOrder") ?? 0);
  const sortOrder = Number.isFinite(sortOrderRaw) ? sortOrderRaw : 0;

  const minPartySize = Number(formData.get("minPartySize"));
  const maxPartySize = Number(formData.get("maxPartySize"));
  if (
    !Number.isFinite(minPartySize) ||
    !Number.isFinite(maxPartySize) ||
    minPartySize < 1 ||
    maxPartySize < minPartySize
  ) {
    return { ok: false, error: "Party size range is invalid: max must be at least min, and min at least 1." };
  }

  const minDurationMinutes = Number(formData.get("minDurationMinutes"));
  const maxDurationMinutes = Number(formData.get("maxDurationMinutes"));
  if (
    !Number.isFinite(minDurationMinutes) ||
    !Number.isFinite(maxDurationMinutes) ||
    minDurationMinutes < 15 ||
    maxDurationMinutes < minDurationMinutes
  ) {
    return { ok: false, error: "Duration range is invalid: max must be at least min, and min at least 15 minutes." };
  }

  // "Bigger groups stay longer" rows: partyRuleFrom[i] guests or more book
  // for at least partyRuleMin[i] minutes. A row with no size is skipped, so
  // clearing the size removes the rule.
  const ruleFroms = formData.getAll("partyRuleFrom").map((v) => String(v).trim());
  const ruleMins = formData.getAll("partyRuleMin").map((v) => String(v).trim());
  const rawRules: { fromPartySize: number; minDurationMinutes: number }[] = [];
  for (let i = 0; i < ruleFroms.length; i++) {
    if (!ruleFroms[i]) continue;
    const fromPartySize = Number(ruleFroms[i]);
    const ruleMin = Number(ruleMins[i]);
    if (!Number.isInteger(fromPartySize) || fromPartySize < 2) {
      return { ok: false, error: "A bigger-group rule needs a group size of 2 or more." };
    }
    if (!Number.isFinite(ruleMin)) {
      return { ok: false, error: "Choose the shortest stay for each bigger-group rule." };
    }
    if (ruleMin <= minDurationMinutes) {
      return { ok: false, error: `The stay for groups of ${fromPartySize}+ must be longer than the shortest stay, or the rule does nothing.` };
    }
    if (ruleMin > maxDurationMinutes) {
      return { ok: false, error: `The stay for groups of ${fromPartySize}+ is longer than the longest stay, so they couldn't book at all.` };
    }
    rawRules.push({ fromPartySize, minDurationMinutes: ruleMin });
  }
  const partyRules = parsePartyDurationRules(rawRules);
  if (partyRules.length !== rawRules.length) {
    return { ok: false, error: "Two bigger-group rules have the same group size." };
  }

  const durationStepMinutes = Number(formData.get("durationStepMinutes") ?? 30);
  const startTimeStepMinutes = Number(formData.get("startTimeStepMinutes") ?? 15);
  if (!Number.isFinite(durationStepMinutes) || durationStepMinutes < 5) {
    return { ok: false, error: "Duration step must be at least 5 minutes." };
  }
  if (!Number.isFinite(startTimeStepMinutes) || startTimeStepMinutes < 5) {
    return { ok: false, error: "Start time step must be at least 5 minutes." };
  }

  const depositTypeRaw = String(formData.get("depositType") ?? "NONE");
  if (!DEPOSIT_TYPES.includes(depositTypeRaw as DepositType)) {
    return { ok: false, error: `Invalid deposit type: "${depositTypeRaw}"` };
  }
  const depositType = depositTypeRaw as DepositType;

  let depositAmount: number | null = null;
  if (depositType !== "NONE") {
    const pounds = Number(formData.get("depositAmountPounds"));
    if (!Number.isFinite(pounds) || pounds <= 0) {
      return { ok: false, error: "Enter a deposit amount greater than £0 for this deposit type." };
    }
    depositAmount = Math.round(pounds * 100);
  }

  const requiresPreOrder = formData.get("requiresPreOrder") === "on";
  const preOrderPaymentRequired = formData.get("preOrderPaymentRequired") === "on";
  const preOrderMenuId = String(formData.get("preOrderMenuId") ?? "").trim() || null;

  const parseItemBound = (raw: FormDataEntryValue | null): number | null | "invalid" => {
    const v = String(raw ?? "").trim();
    if (v === "") return null;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0) return "invalid";
    return n;
  };
  const preOrderMinItemsPerPerson = parseItemBound(formData.get("preOrderMinItemsPerPerson"));
  const preOrderMaxItemsPerPerson = parseItemBound(formData.get("preOrderMaxItemsPerPerson"));
  if (preOrderMinItemsPerPerson === "invalid" || preOrderMaxItemsPerPerson === "invalid") {
    return { ok: false, error: "Items per guest must be a whole number (0 or more), or left blank." };
  }
  if (
    preOrderMinItemsPerPerson !== null &&
    preOrderMaxItemsPerPerson !== null &&
    preOrderMinItemsPerPerson > preOrderMaxItemsPerPerson
  ) {
    return { ok: false, error: "Min items per guest can't be more than max items per guest." };
  }

  // "Online bookings": confirm straight away (null), always an enquiry (0,
  // since every party is bigger than 0, which the guest site already
  // treats as an enquiry), or an enquiry above a group size (that number).
  const enquiryMode = String(formData.get("enquiryMode") ?? "");
  const enquiryThresholdRaw = enquiryMode === "over" || enquiryMode === "" ? String(formData.get("enquiryThresholdPartySize") ?? "").trim() : "";
  let enquiryThresholdPartySize: number | null = enquiryMode === "always" ? 0 : null;
  if (enquiryMode === "over" && enquiryThresholdRaw === "") {
    return { ok: false, error: "Enter the group size above which bookings come in as enquiries." };
  }
  if (enquiryThresholdRaw !== "") {
    const parsed = Number(enquiryThresholdRaw);
    if (!Number.isFinite(parsed) || parsed < 1) {
      return { ok: false, error: "Enquiry threshold must be a positive number of guests, or left blank." };
    }
    if (parsed > maxPartySize) {
      return {
        ok: false,
        error: "Enquiry threshold can't be above the type's max party size. Nothing would ever exceed it.",
      };
    }
    enquiryThresholdPartySize = parsed;
  }

  const autoConfirmLeadRaw = String(formData.get("autoConfirmMinLeadMinutes") ?? "").trim();
  let autoConfirmMinLeadMinutes: number | null = null;
  if (autoConfirmLeadRaw !== "") {
    const parsed = Number(autoConfirmLeadRaw);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return { ok: false, error: "Auto-confirm notice must be zero or a positive number of minutes, or left blank." };
    }
    autoConfirmMinLeadMinutes = parsed;
  }

  const bookingCutoffRaw = String(formData.get("bookingCutoffDays") ?? "").trim();
  let bookingCutoffDays: number | null = null;
  if (bookingCutoffRaw !== "") {
    const parsed = Number(bookingCutoffRaw);
    if (!Number.isInteger(parsed) || parsed < 0) {
      return { ok: false, error: "Booking cut-off must be a whole number of days (0 or more), or left blank." };
    }
    bookingCutoffDays = parsed;
  }

  const colorRaw = String(formData.get("color") ?? "").trim();
  if (colorRaw && !/^#[0-9a-fA-F]{6}$/.test(colorRaw)) {
    return { ok: false, error: `"${colorRaw}" isn't a valid colour.` };
  }
  const color = colorRaw || null;

  const runsUntilClose = formData.get("runsUntilClose") === "on";

  // The single type-level booking window has been removed from the form:
  // per-day windows (BookingType.dayWindows) are the only windowing control
  // now, so the type-level window is always cleared here. A day with no
  // per-day window falls back to the venue's opening hours.

  const availableDaysOfWeek = formData
    .getAll("availableDaysOfWeek")
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);

  const tableFillModeRaw = String(formData.get("tableFillMode") ?? "PER_BOOKING");
  if (!TABLE_FILL_MODES.includes(tableFillModeRaw as TableFillMode)) {
    return { ok: false, error: `Invalid table fill mode: "${tableFillModeRaw}"` };
  }
  const tableFillMode = tableFillModeRaw as TableFillMode;

  const minLeadMinutes = optionalInt(formData, "minLeadMinutes", 0, "Minimum notice");
  const maxDaysAhead = optionalInt(formData, "maxDaysAhead", 1, "How far ahead");
  const maxCoversPerInterval = optionalInt(formData, "maxCoversPerInterval", 1, "Guests per time slot");
  const coversInterval = optionalInt(formData, "coversIntervalMinutes", 5, "Time slot length");
  const ticketCapacity = optionalInt(formData, "ticketCapacity", 1, "Places per session");
  const preOrderDeadlineDays = optionalInt(formData, "preOrderDeadlineDays", 1, "Food choices deadline");
  const minSpendPence = optionalPence(formData, "minSpendPounds", "Minimum spend");
  const noShowFeePence = optionalPence(formData, "noShowFeePounds", "No-show fee");
  for (const v of [minLeadMinutes, maxDaysAhead, maxCoversPerInterval, coversInterval, ticketCapacity, preOrderDeadlineDays, minSpendPence, noShowFeePence]) {
    if (isErr(v)) return { ok: false, error: v.error };
  }
  const capacityMode = formData.get("capacityMode") === "TICKETED" ? "TICKETED" : "TABLES";
  if (capacityMode === "TICKETED" && ticketCapacity == null) {
    return { ok: false, error: "Set how many places each session has." };
  }
  if (requiresPreOrder && !preOrderMenuId) {
    return { ok: false, error: "Choose which menu the pre-order uses." };
  }
  if (formData.get("isGroupParty") === "on") {
    if (!requiresPreOrder) return { ok: false, error: "Turn on the pre-order to let each guest pick their own food." };
    if (preOrderPaymentRequired) return { ok: false, error: "Group food choices are paid on the night. Set the pre-order to paid on the day." };
  }
  if (noShowFeePence != null && depositType !== "NONE") {
    return { ok: false, error: "Use either a deposit or a card guarantee, not both. A deposit already covers no-shows." };
  }

  return {
    ok: true,
    fields: {
      name,
      description,
      active,
      isPrivateHireType,
      bufferMinutes,
      sortOrder,
      minPartySize,
      maxPartySize,
      minDurationMinutes,
      maxDurationMinutes,
      durationStepMinutes,
      startTimeStepMinutes,
      partyDurationRules: partyRules.length > 0 ? partyRules.map((r) => ({ ...r })) : Prisma.DbNull,
      depositType,
      depositAmount,
      requiresPreOrder,
      preOrderPaymentRequired,
      preOrderMenuId,
      preOrderMinItemsPerPerson,
      preOrderMaxItemsPerPerson,
      enquiryThresholdPartySize,
      autoConfirmMinLeadMinutes,
      bookingCutoffDays,
      color,
      runsUntilClose,
      earliestBookingTime: null,
      latestBookingTime: null,
      availableDaysOfWeek,
      tableFillMode,
      minLeadMinutes: minLeadMinutes as number | null,
      maxDaysAhead: maxDaysAhead as number | null,
      maxCoversPerInterval: maxCoversPerInterval as number | null,
      coversIntervalMinutes: (coversInterval as number | null) ?? 30,
      minSpendPence: minSpendPence as number | null,
      minSpendPerGuest: formData.get("minSpendPerGuest") === "on",
      minSpendPrepaid: formData.get("minSpendPrepaid") === "on",
      requiresAgeConfirmation: formData.get("requiresAgeConfirmation") === "on",
      capacityMode,
      ticketCapacity: capacityMode === "TICKETED" ? (ticketCapacity as number) : null,
      waitlistEnabled: formData.get("waitlistEnabled") === "on",
      openOnSpecialDates: formData.get("openOnSpecialDates") === "on",
      preOrderDeadlineDays: preOrderDeadlineDays as number | null,
      isGroupParty: formData.get("isGroupParty") === "on",
      noShowFeePence: noShowFeePence as number | null,
      noShowFeePerGuest: formData.get("noShowFeePerGuest") !== "off",
    },
  };
}

/** Extras offered on this type: addOn_<id> checkboxes, limited to the venue's own add-ons. */
async function parseAddOns(formData: FormData, venueId: string): Promise<string[]> {
  const all = await prisma.addOn.findMany({ where: { venueId }, select: { id: true } });
  return all.filter((a) => formData.get(`addOn_${a.id}`) === "on").map((a) => a.id);
}

/**
 * Reads the area_<id>_selected/area_<id>_priority pairs booking-type-fields
 * renders per venue area (see that file) and validates each priority, one
 * lookup per area rather than parallel array fields, so selection and
 * priority can never get out of sync by index.
 */
async function parseAreaPriorities(
  formData: FormData,
  venueId: string,
): Promise<{ ok: true; rows: { areaId: string; priority: number }[] } | { ok: false; error: string }> {
  const areas = await prisma.area.findMany({ where: { venueId }, select: { id: true } });
  const rows: { areaId: string; priority: number }[] = [];
  for (const area of areas) {
    if (formData.get(`area_${area.id}_selected`) !== "on") continue;
    const priorityRaw = Number(formData.get(`area_${area.id}_priority`) ?? 0);
    if (!Number.isFinite(priorityRaw)) return { ok: false, error: "Area priority must be a number." };
    rows.push({ areaId: area.id, priority: Math.trunc(priorityRaw) });
  }
  return { ok: true, rows };
}

/**
 * Parses and validates the "Date override" rows, see DateOverrideField.
 * The field names are parallel arrays (one entry per row, in the same
 * order the rows were rendered). Every field submits exactly one value per
 * row, including "Can book" - that one is a checkbox in the UI but rides
 * on an always-present hidden input under the hood (see DateOverrideField's
 * doc comment), specifically so it can't silently drop out of index
 * alignment with the others the way a bare unchecked checkbox would.
 */
function parseDateOverrides(formData: FormData):
  | { ok: true; rows: { dateFrom: Date; dateTo: Date; startTime: string | null; endTime: string | null; allow: boolean; note: string | null }[] }
  | { ok: false; error: string } {
  const dateFroms = formData.getAll("dateOverrideDateFrom").map(String);
  const dateTos = formData.getAll("dateOverrideDateTo").map(String);
  const startTimes = formData.getAll("dateOverrideStartTime").map(String);
  const endTimes = formData.getAll("dateOverrideEndTime").map(String);
  const canBooks = formData.getAll("dateOverrideCanBook").map(String);
  const notes = formData.getAll("dateOverrideNote").map(String);

  const rows: { dateFrom: Date; dateTo: Date; startTime: string | null; endTime: string | null; allow: boolean; note: string | null }[] = [];
  for (let i = 0; i < dateFroms.length; i++) {
    const dateFromStr = dateFroms[i];
    const dateToStr = dateTos[i];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateFromStr) || !/^\d{4}-\d{2}-\d{2}$/.test(dateToStr)) {
      return { ok: false, error: `"${dateFromStr}" - "${dateToStr}" isn't a valid date range.` };
    }
    const dateFrom = new Date(`${dateFromStr}T00:00:00.000Z`);
    const dateTo = new Date(`${dateToStr}T00:00:00.000Z`);
    if (dateTo < dateFrom) {
      return { ok: false, error: `Date override ${dateFromStr} - ${dateToStr}: end date must be on or after start date.` };
    }
    const startTime = startTimes[i]?.trim() || null;
    const endTime = endTimes[i]?.trim() || null;
    if ((startTime == null) !== (endTime == null)) {
      return { ok: false, error: `Date override ${dateFromStr} - ${dateToStr}: set both a start and end time, or leave both blank.` };
    }
    const note = notes[i]?.trim() || null;
    rows.push({ dateFrom, dateTo, startTime, endTime, allow: canBooks[i] === "on", note });
  }
  return { ok: true, rows };
}

/**
 * Parses the optional per-day booking windows (see BookingType.dayWindows).
 * One earliest/latest time pair per weekday; a day with both blank is
 * skipped (that day falls back to the type-level window).
 */
function parseDayWindows(formData: FormData):
  | { ok: true; rows: { dayOfWeek: number; earliestBookingTime: string; latestBookingTime: string }[] }
  | { ok: false; error: string } {
  const rows: { dayOfWeek: number; earliestBookingTime: string; latestBookingTime: string }[] = [];
  for (let dow = 0; dow <= 6; dow++) {
    const e = String(formData.get(`dayWindow_${dow}_earliest`) ?? "").trim();
    const l = String(formData.get(`dayWindow_${dow}_latest`) ?? "").trim();
    if (!e && !l) continue;
    if (!e || !l) return { ok: false, error: "Set both an earliest and latest time for a per-day window, or leave both blank." };
    const timeRe = /^\d{1,2}:\d{2}$/;
    if (!timeRe.test(e) || !timeRe.test(l)) return { ok: false, error: "Per-day window times must be valid times." };
    // e > l means the window crosses midnight (e.g. 18:00 to 02:00).
    // e === l is a single sitting (brunch at 15:00 only).
    rows.push({ dayOfWeek: dow, earliestBookingTime: e, latestBookingTime: l });
  }
  return { ok: true, rows };
}

/**
 * A business without tables (courses, visits) always counts places per
 * session, and never has private hire, an age check, pre-orders or a
 * minimum spend, whatever the form sent.
 */
async function fitBusiness(companyId: string, fields: ParsedFields): Promise<{ ok: true } | { ok: false; error: string }> {
  if ((await getBusinessType(companyId)) === "HOSPITALITY") return { ok: true };
  if (fields.ticketCapacity == null) return { ok: false, error: "Set how many places each session has." };
  Object.assign(fields, {
    capacityMode: "TICKETED",
    isPrivateHireType: false,
    requiresAgeConfirmation: false,
    requiresPreOrder: false,
    preOrderPaymentRequired: false,
    preOrderMenuId: null,
    isGroupParty: false,
    minSpendPence: null,
    minSpendPrepaid: false,
    runsUntilClose: false,
    tableFillMode: "PER_BOOKING",
  } satisfies Partial<ParsedFields>);
  return { ok: true };
}

export async function createBookingType(formData: FormData): Promise<ActionResult> {
  const session = await requireAdminSession();
  const venue = await resolveVenue(formData);
  if ("error" in venue) return venue;
  const parsed = parseFields(formData);
  if (!parsed.ok) return { error: parsed.error };
  const { fields } = parsed;
  const fit = await fitBusiness(session.companyId, fields);
  if (!fit.ok) return { error: fit.error };
  const areaPriorities = await parseAreaPriorities(formData, venue.id);
  if (!areaPriorities.ok) return { error: areaPriorities.error };
  const dateOverrides = parseDateOverrides(formData);
  if (!dateOverrides.ok) return { error: dateOverrides.error };
  const dayWindows = parseDayWindows(formData);
  if (!dayWindows.ok) return { error: dayWindows.error };

  const slug = await uniqueSlug(venue.id, slugify(fields.name));
  const addOnIds = await parseAddOns(formData, venue.id);

  await prisma.bookingType.create({
    data: {
      venueId: venue.id,
      slug,
      ...fields,
      areaPriorities: { createMany: { data: areaPriorities.rows } },
      dateOverrides: { createMany: { data: dateOverrides.rows } },
      dayWindows: { createMany: { data: dayWindows.rows } },
      addOns: { createMany: { data: addOnIds.map((addOnId) => ({ addOnId })) } },
    },
  });
  revalidatePath(`/admin/${venue.slug}/booking-types`);
  redirect(`/admin/${venue.slug}/booking-types`);
}

export async function updateBookingType(formData: FormData): Promise<ActionResult> {
  const session = await requireAdminSession();
  const venue = await resolveVenue(formData);
  if ("error" in venue) return venue;
  const id = String(formData.get("id") ?? "");
  const parsed = parseFields(formData);
  if (!parsed.ok) return { error: parsed.error };
  const { fields } = parsed;
  const fit = await fitBusiness(session.companyId, fields);
  if (!fit.ok) return { error: fit.error };
  const areaPriorities = await parseAreaPriorities(formData, venue.id);
  if (!areaPriorities.ok) return { error: areaPriorities.error };
  const dateOverrides = parseDateOverrides(formData);
  if (!dateOverrides.ok) return { error: dateOverrides.error };
  const dayWindows = parseDayWindows(formData);
  if (!dayWindows.ok) return { error: dayWindows.error };

  const owned = await prisma.bookingType.findFirst({ where: { id, venueId: venue.id }, select: { id: true } });
  if (!owned) return { error: "Booking type not found for this venue." };
  const addOnIds = await parseAddOns(formData, venue.id);

  // Whole-row replace for both join tables, in the same transaction as the
  // scalar update, simpler and safer than diffing old vs. new rows, and
  // these tables are small (a handful of areas/overrides per booking type
  // at most).
  await prisma.$transaction([
    prisma.bookingType.updateMany({ where: { id, venueId: venue.id }, data: fields }),
    prisma.bookingTypeArea.deleteMany({ where: { bookingTypeId: id } }),
    ...(areaPriorities.rows.length > 0
      ? [prisma.bookingTypeArea.createMany({ data: areaPriorities.rows.map((r) => ({ ...r, bookingTypeId: id })) })]
      : []),
    prisma.bookingTypeDateOverride.deleteMany({ where: { bookingTypeId: id } }),
    ...(dateOverrides.rows.length > 0
      ? [
          prisma.bookingTypeDateOverride.createMany({
            data: dateOverrides.rows.map((r) => ({ ...r, bookingTypeId: id })),
          }),
        ]
      : []),
    prisma.bookingTypeDayWindow.deleteMany({ where: { bookingTypeId: id } }),
    ...(dayWindows.rows.length > 0
      ? [prisma.bookingTypeDayWindow.createMany({ data: dayWindows.rows.map((r) => ({ ...r, bookingTypeId: id })) })]
      : []),
    prisma.addOnBookingType.deleteMany({ where: { bookingTypeId: id } }),
    ...(addOnIds.length > 0 ? [prisma.addOnBookingType.createMany({ data: addOnIds.map((addOnId) => ({ addOnId, bookingTypeId: id })) })] : []),
  ]);

  revalidatePath(`/admin/${venue.slug}/booking-types`);
  redirect(`/admin/${venue.slug}/booking-types`);
}

export async function deleteBookingType(formData: FormData): Promise<ActionResult> {
  await requireAdminSession();
  const venue = await resolveVenue(formData);
  if ("error" in venue) return venue;
  const id = String(formData.get("id") ?? "");

  const bookingType = await prisma.bookingType.findFirst({
    where: { id, venueId: venue.id },
    select: { name: true },
  });
  if (!bookingType) return { error: "Booking type not found for this venue." };

  const bookingCount = await prisma.booking.count({ where: { bookingTypeId: id } });
  if (bookingCount > 0) {
    // Real bookings reference this row, hard-deleting would either fail on
    // the FK or, worse, cascade and destroy booking history. Deactivating
    // is the only safe path once a type has ever been used.
    await prisma.bookingType.updateMany({ where: { id, venueId: venue.id }, data: { active: false } });
    revalidatePath(`/admin/${venue.slug}/booking-types`);
    return {
      error: `"${bookingType.name}" has ${bookingCount} booking(s) against it, so it can't be deleted. It's been deactivated instead.`,
    };
  }

  await prisma.bookingType.deleteMany({ where: { id, venueId: venue.id } });
  revalidatePath(`/admin/${venue.slug}/booking-types`);
}

/**
 * Persists a new booking-type display order from the drag-to-reorder list
 * (see SortableList). Sets each type's sortOrder to its position in
 * orderedIds; only ids belonging to this venue are touched, so a stray id
 * can't reorder another venue's types. Called directly from the client (not
 * via a form), so it takes plain args rather than FormData.
 */
export async function reorderBookingTypes(venueId: string, orderedIds: string[]): Promise<void> {
  await requireAdminSession();
  const venue = await adminVenueById(venueId);
  if (!venue) return;

  const owned = await prisma.bookingType.findMany({ where: { venueId: venue.id }, select: { id: true } });
  const ownedIds = new Set(owned.map((b) => b.id));

  await prisma.$transaction(
    orderedIds
      .filter((id) => ownedIds.has(id))
      .map((id, index) => prisma.bookingType.update({ where: { id }, data: { sortOrder: index } })),
  );

  revalidatePath(`/admin/${venue.slug}/booking-types`);
}
