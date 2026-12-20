/**
 * What kind of business a company is (Company.businessType). It decides
 * which parts of the app the company sees, and a few words:
 *
 * - HOSPITALITY: bars and restaurants. Tables, floor plan, private hire,
 *   pre-order menus, walk-ins and the door guest list. Life & Soul.
 * - CLASSES: courses and classes sold as places per session at set times.
 *   No tables: every booking type counts places (capacityMode TICKETED).
 * - VISITS: appointments held at the customer's own site, like a software
 *   demo at their office. Also places per session, no tables.
 *
 * Set in HQ. Everything that hides or renames something reads it from here,
 * so a new type is one entry in BUSINESS_TYPES.
 */
export type BusinessType = "HOSPITALITY" | "CLASSES" | "VISITS";

export interface BusinessFeatures {
  /** Tables, areas, floor plan, Where they sit, walk-ins. */
  tables: boolean;
  /** Private hire types and private-hire-only days. */
  privateHire: boolean;
  /** Food and drink menus and pre-orders. */
  preOrders: boolean;
  /** The door list for a night (Guest list). */
  guestList: boolean;
  /** Over-18s age check and minimum spend on booking types. */
  hospitalityRules: boolean;
}

export interface BusinessWords {
  /** The diary's heading after the venue's name. */
  diary: string;
  /** One person booked: "guest", "attendee". */
  person: string;
  people: string;
  /** The label on the website button. */
  bookButton: string;
}

export interface BusinessTypeInfo {
  id: BusinessType;
  label: string;
  blurb: string;
  features: BusinessFeatures;
  words: BusinessWords;
}

const NO_TABLES: BusinessFeatures = { tables: false, privateHire: false, preOrders: false, guestList: false, hospitalityRules: false };

export const BUSINESS_TYPES: Record<BusinessType, BusinessTypeInfo> = {
  HOSPITALITY: {
    id: "HOSPITALITY",
    label: "Hospitality",
    blurb: "Bars and restaurants: tables, floor plan, private hire and pre-orders.",
    features: { tables: true, privateHire: true, preOrders: true, guestList: true, hospitalityRules: true },
    words: { diary: "Table diary", person: "guest", people: "guests", bookButton: "Book a table" },
  },
  CLASSES: {
    id: "CLASSES",
    label: "Courses and classes",
    blurb: "Places on a course or class at set times. No tables or floor plan.",
    features: NO_TABLES,
    words: { diary: "Sessions", person: "attendee", people: "attendees", bookButton: "Book a place" },
  },
  VISITS: {
    id: "VISITS",
    label: "Appointments at the customer's site",
    blurb: "Visits you make to the customer, like a demo at their office. No tables or floor plan.",
    features: NO_TABLES,
    words: { diary: "Appointments", person: "attendee", people: "attendees", bookButton: "Book a demo" },
  },
};

export const BUSINESS_TYPE_IDS = Object.keys(BUSINESS_TYPES) as BusinessType[];

export function isBusinessType(v: unknown): v is BusinessType {
  return typeof v === "string" && v in BUSINESS_TYPES;
}

export function businessInfo(type: BusinessType | null | undefined): BusinessTypeInfo {
  return BUSINESS_TYPES[type ?? "HOSPITALITY"] ?? BUSINESS_TYPES.HOSPITALITY;
}
