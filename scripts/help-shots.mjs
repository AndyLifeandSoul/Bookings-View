/**
 * Close-up pictures for the in-app guide (public/help/<name>.jpg), taken from
 * the demo venue on a local copy of the app. Each one is cropped to the
 * part of the page a step talks about, with a ring around the exact button
 * or box.
 *
 * Run with the staff app on http://localhost:3100 and the demo data loaded:
 *
 *   HELP_EMAIL=... HELP_PASSWORD=... node scripts/help-shots.mjs [name ...]
 *
 * Text that would give away a real business or a test address is swapped
 * for the demo's before each picture.
 */
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Playwright comes from the machine running the script, not the app.
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = process.env.HELP_BASE || "http://localhost:3100";
const OUT = path.join(__dirname, "..", "public", "help");
const DAY = process.env.HELP_DAY || "2026-12-30";
const BOOKING = process.env.HELP_BOOKING || "bk_demo_6";
const TYPE = process.env.HELP_TYPE || "";

// The box around something: its nearest card or section.
const card = (loc) => loc.locator("xpath=ancestor::*[self::section or self::form or contains(@class,'rounded-2xl') or contains(@class,'rounded-xl')][1]");
const button = (name) => (p) => p.getByRole("button", { name, exact: true }).first();
const link = (name) => (p) => p.getByRole("link", { name, exact: true }).first();
const label = (t) => (p) => p.locator("label").filter({ hasText: t }).first();
const heading = (t) => (p) => p.getByRole("heading", { name: t, exact: true }).first();

/** name, url, crop (what to show), ring (what to circle), before (clicks first), pad, maxH. */
const SHOTS = [
  { name: "start-checklist", url: "/admin/settings?venue=dv8", crop: (p) => card(p.getByText(/ready for bookings/).first()), ring: (p) => p.locator("a").filter({ hasText: "Contact details" }).first() },
  { name: "start-tiles", url: "/admin/settings?venue=dv8", crop: (p) => heading("Your venue")(p).locator("xpath=.."), ring: (p) => p.locator("a").filter({ hasText: "Venue profile" }).first() },
  { name: "diary-dates", url: `/staff/dv8/diary?date=${DAY}`, crop: (p) => link("Prev")(p).locator("xpath=.."), ring: (p) => link("Prev")(p).locator("xpath=..").getByRole("button").first() },
  { name: "diary-zoom", url: `/staff/dv8/diary?date=${DAY}`, crop: (p) => button("4 hrs")(p).locator("xpath=../.."), ring: (p) => button("4 hrs")(p).locator("xpath=.."), pad: 24 },
  { name: "diary-booking", url: `/staff/dv8/diary?date=${DAY}`, crop: (p) => p.getByText("Harper", { exact: true }).nth(1).locator("xpath=ancestor::*[contains(@class,'absolute')][1]"), ring: (p) => p.getByText("Harper", { exact: true }).nth(1).locator("xpath=ancestor::*[contains(@class,'absolute')][1]"), pad: 110 },
  { name: "diary-toolbar", url: `/staff/dv8/diary?date=${DAY}`, crop: (p) => button("Refresh")(p).locator("xpath=.."), ring: (p) => p.getByRole("button", { name: /^New/ }).first(), pad: 20 },
  { name: "new-menu", url: `/staff/dv8/diary?date=${DAY}`, before: async (p) => p.getByRole("button", { name: /^New/ }).first().click(), crop: (p) => p.getByRole("menu").first(), ring: (p) => p.getByRole("menuitem", { name: "Booking" }), pad: 70 },
  { name: "new-booking-finish", url: `/staff/dv8/bookings/new?date=${DAY}`, crop: (p) => card(heading("Finish")(p)), ring: button("Add booking") },
  { name: "booking-checkin", url: `/staff/dv8/bookings/${BOOKING}`, crop: (p) => card(button("Check in")(p)), ring: button("Check in") },
  { name: "booking-save", url: `/staff/dv8/bookings/${BOOKING}`, crop: (p) => button("Save changes")(p).locator("xpath=.."), ring: (p) => button("Save changes")(p).locator("xpath=.."), pad: 40 },
  { name: "booking-payment", url: `/staff/dv8/bookings/${BOOKING}`, crop: (p) => heading("Payments")(p).locator("xpath=.."), ring: button("Request a payment") },
  { name: "enquiries-board", url: "/staff/dv8/enquiries", crop: (p) => p.getByRole("heading", { name: /^New/ }).first().locator("xpath=../../.."), ring: (p) => p.getByRole("heading", { name: /^New/ }).first().locator("xpath=.."), maxH: 520 },
  { name: "floor-plan-live", url: "/staff/dv8/floor", crop: (p) => p.locator(".page"), maxH: 560 },
  { name: "guestlist-add", url: "/staff/dv8/guest-list", crop: (p) => card(p.getByRole("heading", { name: /Add to the list/ }).first()), ring: button("Add to the list") },
  { name: "profile-contact", url: "/admin/dv8/details", crop: (p) => card(heading("Contact details")(p)), ring: (p) => p.locator("input[name=email]") },
  { name: "profile-look", url: "/admin/dv8/details", crop: (p) => card(heading("Look and feel")(p)), ring: (p) => p.getByText("Preview", { exact: true }).first().locator("xpath=.."), maxH: 700 },
  { name: "hours-week", url: "/admin/dv8/hours", crop: (p) => heading("Every week")(p).locator("xpath=.."), ring: button("Save weekly hours"), maxH: 620 },
  { name: "hours-special", url: "/admin/dv8/hours", crop: (p) => card(heading("Add a special date")(p)), ring: (p) => p.locator("fieldset").filter({ hasText: "What happens" }).first() },
  { name: "tables-areas", url: "/admin/dv8/tables", crop: (p) => heading("Areas")(p).locator("xpath=.."), ring: button("Add area"), maxH: 560 },
  { name: "tables-grid", url: "/admin/dv8/tables", crop: (p) => heading("Tables")(p).locator("xpath=../.."), ring: button("Add table"), maxH: 520 },
  { name: "tables-combos", url: "/admin/dv8/tables", crop: (p) => heading("Table combinations")(p).locator("xpath=.."), ring: button("Create combination"), maxH: 620 },
  { name: "floorplan-edit", url: "/admin/dv8/floor-plan", crop: (p) => button("Save floor plan")(p).locator("xpath=ancestor::div[contains(@class,'flex-col')][1]"), ring: button("Save floor plan"), maxH: 600 },
  { name: "bt-presets", url: "/admin/dv8/booking-types/new", crop: (p) => card(heading("What are people booking?")(p)), ring: button("Bottomless brunch") },
  { name: "bt-sections", url: TYPE ? `/admin/dv8/booking-types/${TYPE}` : "/admin/dv8/booking-types", crop: (p) => p.locator("nav[aria-label=Sections]"), ring: (p) => p.locator("nav[aria-label=Sections]"), pad: 30 },
  { name: "bt-summary", url: TYPE ? `/admin/dv8/booking-types/${TYPE}` : "/admin/dv8/booking-types", crop: (p) => p.locator("aside").filter({ hasText: "What customers will get" }), ring: (p) => p.getByText("What customers will get").first(), pad: 30 },
  { name: "rules-online", url: "/admin/dv8/rules", crop: (p) => card(heading("Online booking")(p)), ring: label("Take bookings online") },
  { name: "rules-cancel", url: "/admin/dv8/rules", crop: (p) => card(heading("Cancellations")(p)), ring: (p) => p.locator("input[name=refundCutoffHours]") },
  { name: "rules-busy", url: "/admin/dv8/rules", crop: (p) => card(heading("Busy times")(p)), ring: (p) => p.locator("input[name=maxArrivalsPer30Min]").locator("xpath=ancestor::div[contains(@class,'grid')][1]") },
  { name: "payments-status", url: "/admin/dv8/payments", crop: (p) => card(heading("Your payment account")(p)), ring: (p) => p.getByRole("link", { name: /Ask us/ }).first() },
  { name: "emails-alerts", url: "/admin/dv8/emails", crop: (p) => card(heading("Alerts to your team")(p)), ring: label("Morning summary") },
  { name: "emails-copy", url: "/admin/dv8/emails", crop: (p) => card(heading("Booking confirmed")(p)), ring: (p) => p.getByText("Preview", { exact: true }).first().locator("xpath=.."), maxH: 640 },
  { name: "extras-add", url: "/admin/dv8/extras", crop: (p) => card(heading("Add an extra")(p)), ring: button("Add extra"), maxH: 620 },
  { name: "offers-new", url: "/admin/dv8/offers", crop: (p) => card(heading("New offer code")(p)), ring: (p) => p.locator("input[name=code]").first() },
  { name: "customers-filters", url: "/admin/customers", crop: (p) => p.locator("form[method=get]").first(), ring: (p) => p.locator("input[name=q]") },
  { name: "customers-marketing", url: "/admin/customers", crop: (p) => link("Marketing list")(p).locator("xpath=../.."), ring: link("Marketing list"), pad: 24 },
  { name: "bp-links", url: "/admin/dv8/booking-page", crop: (p) => heading("Links to share")(p).locator("xpath=.."), ring: (p) => p.getByRole("button", { name: /Copy link/ }).first(), maxH: 560 },
  { name: "bp-embed", url: "/admin/dv8/booking-page", crop: (p) => heading("On your website")(p).locator("xpath=.."), ring: (p) => p.getByRole("button", { name: /Copy code/ }).first() },
  { name: "import-start", url: "/admin/dv8/import", crop: (p) => label("Choose a CSV file")(p).locator("xpath=../.."), ring: label("Choose a CSV file"), pad: 40 },
  { name: "team-new", url: "/admin/staff", crop: (p) => heading("New account")(p).locator("xpath=.."), ring: (p) => p.locator("select[name=role]").first(), maxH: 520 },
  { name: "venues-new", url: "/admin/settings/new-venue", crop: (p) => p.locator("form").first(), ring: (p) => p.locator("input[name=name]").first(), maxH: 640 },
];

const SWAPS = [
  ["http://localhost:3200", "https://bookmein.now"],
  ["localhost:3200", "bookmein.now"],
  ["http://localhost:3000", "https://bookmein.now"],
  ["localhost:3000", "bookmein.now"],
  ["/dv8", "/copper-fox"],
  ["dv8@test.local", "bar@copperfox.example"],
  ["owner@ls.local", "sam@copperfox.example"],
  ["DV8 bar", "Bar team"],
  ["Life & Soul", "Copper Fox Group"],
  ['"dv8"', '"copper-fox"'],
];

const MIN_W = 560;
const MAX_W = 900;
const MIN_H = 200;

const only = new Set(process.argv.slice(2));
const browser = await chromium.launch();
const VIEW = { width: 1440, height: 1100 };
const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 2 });
await ctx.addInitScript(() => {
  addEventListener("DOMContentLoaded", () => {
    const st = document.createElement("style");
    st.textContent = "nextjs-portal{display:none!important} [data-no-shot]{display:none!important} *{transition:none!important;animation:none!important}";
    document.head.appendChild(st);
  });
});
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
await page.goto(`${BASE}/login`);
await page.fill("input[type=email]", process.env.HELP_EMAIL);
await page.fill("input[type=password]", process.env.HELP_PASSWORD);
await Promise.all([page.waitForURL((u) => !u.toString().includes("/login")), page.press("input[type=password]", "Enter")]);

let failed = 0;
const sizes = JSON.parse(await fs.readFile(path.join(OUT, "sizes.json"), "utf8").catch(() => "{}"));
for (const shot of SHOTS) {
  if (only.size && !only.has(shot.name)) continue;
  try {
    await page.goto(BASE + shot.url, { waitUntil: "networkidle" });
    await page.waitForTimeout(500);
    await page.evaluate((swaps) => {
      for (const a of document.querySelectorAll('a[href="/hq"]')) a.remove();
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) for (const [a, b] of swaps) if (n.nodeValue.includes(a)) n.nodeValue = n.nodeValue.split(a).join(b);
      for (const el of document.querySelectorAll("input, textarea")) for (const [a, b] of swaps) if (el.value && el.value.includes(a)) el.value = el.value.split(a).join(b);
    }, SWAPS);
    if (shot.before) {
      await shot.before(page);
      await page.waitForTimeout(400);
    }
    const area = shot.crop(page).first();
    const target = shot.ring ? shot.ring(page).first() : area;
    // Centre the control in a tall window, then measure: everything below is
    // in window coordinates, so the shot never needs a full-page reflow.
    await target.evaluate((el) => el.scrollIntoView({ block: "center", inline: "center" })).catch(() => area.scrollIntoViewIfNeeded());
    await page.waitForTimeout(250);
    let r = null;
    if (shot.ring) {
      r = await target.boundingBox();
      if (r) {
        await page.evaluate((b) => {
          const ring = document.createElement("div");
          Object.assign(ring.style, { position: "absolute", left: `${b.x + scrollX - 6}px`, top: `${b.y + scrollY - 6}px`, width: `${b.width + 12}px`, height: `${b.height + 12}px`, border: "3px solid #e0533d", borderRadius: "10px", boxShadow: "0 0 0 4px rgba(224,83,61,.18)", zIndex: 99998, pointerEvents: "none" });
          document.body.append(ring);
        }, r);
      } else console.warn(`${shot.name}: ring not found`);
    }
    const a = await area.boundingBox();
    if (!a) throw new Error("crop area not found");
    // A close-up that reads at its real size: between MIN and MAX wide,
    // centred on the ringed control when the area is bigger than that, and
    // always wide enough to show the whole ring.
    const pad = shot.pad ?? 28;
    const maxH = shot.maxH ?? 560;
    const focus = r ?? a;
    const vw = VIEW.width;
    const vh = VIEW.height;
    const span = (start, size, want, min, max, fStart, fSize, limit) => {
      const cap = Math.min(limit, Math.max(max, fSize + 40));
      const len = Math.min(cap, Math.max(min, want));
      let from = want <= len ? start - (len - size) / 2 : fStart + fSize / 2 - len / 2;
      from = Math.max(0, Math.min(from, limit - len));
      return [Math.round(from), Math.round(len)];
    };
    const [x, width] = span(a.x, a.width, a.width + pad * 2, MIN_W, MAX_W, focus.x, focus.width, vw);
    const [y, height] = span(a.y, a.height, a.height + pad * 2, MIN_H, maxH, focus.y, focus.height, vh);
    await page.screenshot({ path: path.join(OUT, `${shot.name}.jpg`), type: "jpeg", quality: 82, clip: { x, y, width, height } });
    sizes[shot.name] = { w: width, h: height };
    console.log(shot.name);
  } catch (e) {
    failed++;
    console.warn(`${shot.name}: FAILED ${String(e.message).split("\n")[0]}`);
  }
}
await fs.writeFile(path.join(OUT, "sizes.json"), JSON.stringify(sizes, null, 1) + "\n");
await browser.close();
if (failed) process.exitCode = 1;
