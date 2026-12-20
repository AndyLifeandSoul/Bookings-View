/**
 * Starting points for a new booking type. Picking one fills the form with
 * settings that suit that kind of booking; every value can be changed before
 * saving, and nothing here is stored until the form is submitted. Field
 * meanings match BookingType in schema.prisma.
 */
import type { BusinessType } from "@/lib/business/business-type";

export type PresetId =
  | "table"
  | "drinks"
  | "brunch"
  | "christmas"
  | "event"
  | "area"
  | "private"
  | "blank"
  | "course"
  | "class"
  | "places-blank"
  | "visit"
  | "visit-long";

export interface PresetValues {
  name: string;
  isPrivateHireType: boolean;
  minPartySize: number;
  maxPartySize: number;
  minDurationMinutes: number;
  maxDurationMinutes: number;
  durationStepMinutes: number;
  startTimeStepMinutes: number;
  bufferMinutes: number;
  runsUntilClose: boolean;
  availableDaysOfWeek: number[];
  dayWindows: { dayOfWeek: number; earliestBookingTime: string; latestBookingTime: string }[];
  tableFillMode: "PER_BOOKING" | "WHOLE_AREA" | "WHOLE_VENUE";
  requiresPreOrder: boolean;
  preOrderPaymentRequired: boolean;
  preOrderMinItemsPerPerson: number | null;
  preOrderMaxItemsPerPerson: number | null;
  bookingCutoffDays: number | null;
  // Optional extras; anything left out uses the form's plain default.
  minLeadMinutes?: number | null;
  requiresAgeConfirmation?: boolean;
  capacityMode?: "TABLES" | "TICKETED";
  ticketCapacity?: number | null;
  preOrderDeadlineDays?: number | null;
  isGroupParty?: boolean;
  depositType?: "NONE" | "FIXED" | "PER_HEAD";
  depositPounds?: string;
  enquiryThresholdPartySize?: number | null;
  waitlistEnabled?: boolean;
  openOnSpecialDates?: boolean;
}

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

const BASE: PresetValues = {
  name: "",
  isPrivateHireType: false,
  minPartySize: 1,
  maxPartySize: 10,
  minDurationMinutes: 120,
  maxDurationMinutes: 120,
  durationStepMinutes: 30,
  startTimeStepMinutes: 15,
  bufferMinutes: 0,
  runsUntilClose: false,
  availableDaysOfWeek: EVERY_DAY,
  dayWindows: [],
  tableFillMode: "PER_BOOKING",
  requiresPreOrder: false,
  preOrderPaymentRequired: false,
  preOrderMinItemsPerPerson: null,
  preOrderMaxItemsPerPerson: null,
  bookingCutoffDays: null,
};

export const PRESETS: { id: PresetId; label: string; blurb: string; values: PresetValues }[] = [
  {
    id: "table",
    label: "Food table",
    blurb: "A table for a meal, for a set length of time.",
    values: { ...BASE, name: "Food table", minPartySize: 1, maxPartySize: 8 },
  },
  {
    id: "drinks",
    label: "Drinks table",
    blurb: "A table for drinks. Guests choose how long they stay.",
    values: { ...BASE, name: "Drinks table", minPartySize: 2, maxPartySize: 12, maxDurationMinutes: 180 },
  },
  {
    id: "brunch",
    label: "Bottomless brunch",
    blurb: "A set sitting with a pre-order paid upfront. Closes two days ahead so you can order stock.",
    values: {
      openOnSpecialDates: false,
      ...BASE,
      name: "Bottomless brunch",
      minPartySize: 2,
      maxPartySize: 12,
      minDurationMinutes: 90,
      maxDurationMinutes: 90,
      startTimeStepMinutes: 30,
      availableDaysOfWeek: [6],
      dayWindows: [{ dayOfWeek: 6, earliestBookingTime: "12:00", latestBookingTime: "14:30" }],
      requiresPreOrder: true,
      preOrderPaymentRequired: true,
      preOrderMinItemsPerPerson: 1,
      preOrderMaxItemsPerPerson: 1,
      bookingCutoffDays: 2,
      requiresAgeConfirmation: true,
    },
  },
  {
    id: "christmas",
    label: "Christmas party",
    blurb: "Groups book with a deposit per head, then each guest picks their own food from a shared link.",
    values: {
      openOnSpecialDates: false,
      ...BASE,
      name: "Christmas party",
      minPartySize: 8,
      maxPartySize: 40,
      minDurationMinutes: 180,
      maxDurationMinutes: 180,
      startTimeStepMinutes: 30,
      requiresPreOrder: true,
      preOrderPaymentRequired: false,
      preOrderMinItemsPerPerson: 1,
      isGroupParty: true,
      preOrderDeadlineDays: 7,
      depositType: "PER_HEAD",
      depositPounds: "10",
      enquiryThresholdPartySize: 30,
    },
  },
  {
    id: "event",
    label: "Class or event",
    blurb: "A masterclass, tasting or quiz night sold by the place, up to a set number per session.",
    values: {
      openOnSpecialDates: false,
      ...BASE,
      name: "Cocktail masterclass",
      minPartySize: 1,
      maxPartySize: 10,
      capacityMode: "TICKETED",
      ticketCapacity: 16,
      depositType: "PER_HEAD",
      depositPounds: "35",
      waitlistEnabled: true,
      minDurationMinutes: 90,
      maxDurationMinutes: 90,
      startTimeStepMinutes: 30,
      bookingCutoffDays: 1,
    },
  },
  {
    id: "area",
    label: "Area hire",
    blurb: "Reserves a whole area, every table in it, for one group.",
    values: {
      ...BASE,
      name: "Area hire",
      minPartySize: 10,
      maxPartySize: 60,
      minDurationMinutes: 180,
      maxDurationMinutes: 240,
      durationStepMinutes: 60,
      startTimeStepMinutes: 30,
      tableFillMode: "WHOLE_AREA",
    },
  },
  {
    id: "private",
    label: "Private hire",
    blurb: "The whole venue for one group. Can use your private-hire-only days and hours.",
    values: {
      ...BASE,
      name: "Private hire",
      isPrivateHireType: true,
      minPartySize: 20,
      maxPartySize: 150,
      minDurationMinutes: 240,
      maxDurationMinutes: 360,
      durationStepMinutes: 60,
      startTimeStepMinutes: 30,
      tableFillMode: "WHOLE_VENUE",
    },
  },
  {
    id: "blank",
    label: "Something else",
    blurb: "Start from plain settings and set everything yourself.",
    values: { ...BASE },
  },
];

const WEEKDAYS = [1, 2, 3, 4, 5];
const at = (days: number[], time: string) => days.map((dayOfWeek) => ({ dayOfWeek, earliestBookingTime: time, latestBookingTime: time }));

/** Places per session, nothing up front: the starting point for every non-table type. */
const PLACES: PresetValues = {
  ...BASE,
  minPartySize: 1,
  maxPartySize: 12,
  capacityMode: "TICKETED",
  ticketCapacity: 12,
  waitlistEnabled: true,
  startTimeStepMinutes: 30,
  bookingCutoffDays: 1,
  openOnSpecialDates: false,
};

/** Courses and classes: places on a session at a set time. */
export const CLASS_PRESETS: { id: PresetId; label: string; blurb: string; values: PresetValues }[] = [
  {
    id: "course",
    label: "Full-day course",
    blurb: "One session a day at a set start time, a set number of places.",
    values: {
      ...PLACES,
      name: "One-day course",
      minDurationMinutes: 420,
      maxDurationMinutes: 420,
      startTimeStepMinutes: 60,
      availableDaysOfWeek: WEEKDAYS,
      dayWindows: at(WEEKDAYS, "09:00"),
    },
  },
  {
    id: "class",
    label: "Short class",
    blurb: "A class of an hour or two, at a set time on the days you pick.",
    values: {
      ...PLACES,
      name: "Evening class",
      ticketCapacity: 10,
      maxPartySize: 10,
      minDurationMinutes: 120,
      maxDurationMinutes: 120,
      availableDaysOfWeek: WEEKDAYS,
      dayWindows: at(WEEKDAYS, "18:30"),
    },
  },
  {
    id: "places-blank",
    label: "Something else",
    blurb: "Start from plain settings and set everything yourself.",
    values: { ...PLACES, name: "" },
  },
];

/** Appointments at the customer's site: one visit at a time per time slot. */
export const VISIT_PRESETS: { id: PresetId; label: string; blurb: string; values: PresetValues }[] = [
  {
    id: "visit",
    label: "Demo or visit",
    blurb: "An hour at the customer's place, booked at a time that suits them.",
    values: {
      ...PLACES,
      name: "Product demo",
      ticketCapacity: 1,
      maxPartySize: 10,
      minDurationMinutes: 60,
      maxDurationMinutes: 60,
      startTimeStepMinutes: 30,
      waitlistEnabled: false,
      availableDaysOfWeek: WEEKDAYS,
      minLeadMinutes: 1440,
    },
  },
  {
    id: "visit-long",
    label: "Half-day visit",
    blurb: "A longer visit, like setup or training on site, mornings or afternoons.",
    values: {
      ...PLACES,
      name: "On-site setup",
      ticketCapacity: 1,
      maxPartySize: 20,
      minDurationMinutes: 240,
      maxDurationMinutes: 240,
      startTimeStepMinutes: 60,
      waitlistEnabled: false,
      availableDaysOfWeek: WEEKDAYS,
      minLeadMinutes: 2880,
    },
  },
  {
    id: "places-blank",
    label: "Something else",
    blurb: "Start from plain settings and set everything yourself.",
    values: { ...PLACES, name: "", ticketCapacity: 1, waitlistEnabled: false },
  },
];

/** The starting points that fit this kind of business. */
export function presetsFor(type: BusinessType) {
  return type === "CLASSES" ? CLASS_PRESETS : type === "VISITS" ? VISIT_PRESETS : PRESETS;
}
