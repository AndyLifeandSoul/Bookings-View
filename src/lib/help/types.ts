/**
 * The shape of the in-app guide. Every article is written as numbered steps
 * a new member of staff can follow without help, each step with a close-up
 * picture of the exact button or box it talks about (public/help/<image>.jpg,
 * made by scripts/help-shots.mjs), then answers to the things people get
 * stuck on. The aim is that nobody needs to contact support.
 */
export interface HelpStep {
  /** What to do, in one or two sentences. Bold a button's name with **double stars**. */
  text: string;
  /** A close-up of what this step talks about, in public/help, without the extension. */
  image?: string;
  /** A short extra note under the step. */
  tip?: string;
}

export interface HelpSection {
  heading: string;
  /** Paragraphs before the steps. A line starting "- " is a bullet. */
  body?: string[];
  steps?: HelpStep[];
  /** A worked example, shown in a coloured box. */
  example?: string;
}

export interface HelpQuestion {
  q: string;
  a: string;
}

export interface HelpArticle {
  slug: string;
  title: string;
  group: string;
  summary: string;
  /** Who uses it, so staff can skip the owner-only articles. */
  audience?: "everyone" | "managers" | "owners";
  /** What it's for, in plain words, at the top. */
  intro?: string;
  /** What to have ready, or to set up first. */
  before?: string[];
  sections: HelpSection[];
  /** "If something's not right": the questions people would otherwise ask us. */
  questions?: HelpQuestion[];
  /** Where it lives in the app. */
  openHref?: string;
  openLabel?: string;
  /** Other articles to read next. */
  related?: string[];
  /** When the article was last checked against the app, YYYY-MM-DD. */
  updated?: string;
}

export const GUIDE_UPDATED = "2026-12-20";

/** plainBlurb: the blurb for a business without tables or menus. */
export const HELP_GROUPS: { name: string; slug: string; blurb: string; plainBlurb?: string }[] = [
  { name: "Getting started", slug: "getting-started", blurb: "First steps, going live, getting help" },
  { name: "Running service", slug: "running-service", blurb: "Diary, bookings, enquiries, the door", plainBlurb: "Diary, bookings, enquiries" },
  { name: "Your venue", slug: "your-venue", blurb: "Profile, hours, tables, floor plan", plainBlurb: "Profile and hours" },
  { name: "Bookings", slug: "bookings", blurb: "Booking types, rules, payments" },
  { name: "Guests and selling", slug: "guests-and-selling", blurb: "Emails, menus, extras, offers, customers", plainBlurb: "Emails, extras, offers, customers" },
  { name: "Getting bookings", slug: "getting-bookings", blurb: "Booking page, website, importing" },
  { name: "Your business", slug: "your-business", blurb: "Reports, team, venues" },
];

/** Who can use what an article describes. */
export function whoCanDo(a: HelpArticle): { role: string; can: boolean }[] {
  const level = a.audience ?? "everyone";
  return [
    { role: "Owner", can: true },
    { role: "Manager", can: level !== "owners" },
    { role: "Staff", can: level === "everyone" },
  ];
}

export const groupSlug = (name: string) => HELP_GROUPS.find((g) => g.name === name)?.slug ?? "";
export const sectionId = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

/** All the words in an article, for search. */
export function articleText(a: HelpArticle): string {
  return [
    a.intro ?? "",
    ...(a.before ?? []),
    ...a.sections.flatMap((s) => [s.heading, ...(s.body ?? []), ...(s.steps ?? []).flatMap((st) => [st.text, st.tip ?? ""]), s.example ?? ""]),
    ...(a.questions ?? []).flatMap((q) => [q.q, q.a]),
  ].join(" ");
}
