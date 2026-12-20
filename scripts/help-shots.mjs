/**
 * Screenshots for the in-app guide (public/help/*.jpg), taken from the demo
 * venue on a local copy of the app, cropped to the part being explained and
 * marked with numbered callouts that the article text refers to as (1), (2).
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
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Playwright comes from the machine running the script, not the app.
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = process.env.HELP_BASE || "http://localhost:3100";
const OUT = path.join(__dirname, "..", "public", "help");
const DAY = process.env.HELP_DAY || "2026-12-30";
const BOOKING = process.env.HELP_BOOKING || "bk_demo_6";
const TYPE = process.env.HELP_TYPE || "";

// Each shot: the page, what to crop to (a locator, or the top of the page),
// and the callouts, in order. Locators are functions of the page.
const byText = (t) => (p) => p.getByText(t, { exact: true }).first();
const block = (heading) => (p) => p.locator("section, form > div, div.rounded-2xl").filter({ has: p.getByText(heading, { exact: true }) }).last();
const SHOTS = [
  { name: "settings-home", url: "/admin/settings?venue=dv8", area: (p) => p.locator(".page"), maxH: 760, callouts: [(p) => p.getByText(/ready for bookings/).first().locator("xpath=ancestor::div[contains(@class,'rounded')][1]"), (p) => p.locator("a").filter({ hasText: "Venue profile" }).first()] },
  { name: "diary", url: `/staff/dv8/diary?date=${DAY}`, area: null, maxH: 620, callouts: [(p) => p.getByRole("button", { name: /^New/ }), (p) => p.getByText("Harper", { exact: true }).nth(1), (p) => p.getByRole("button", { name: "4 hrs" })] },
  { name: "new-booking", url: `/staff/dv8/bookings/new?date=${DAY}`, area: null, maxH: 760, callouts: [] },
  { name: "booking", url: `/staff/dv8/bookings/${BOOKING}`, area: null, maxH: 860, callouts: [(p) => p.getByRole("button", { name: "Save changes" }), (p) => p.getByRole("button", { name: "Request a payment" })] },
  { name: "enquiries", url: "/staff/dv8/enquiries", area: null, maxH: 560, callouts: [] },
  { name: "floor", url: "/staff/dv8/floor", area: null, maxH: 640, callouts: [] },
  { name: "venue-profile", url: "/admin/dv8/details", area: (p) => p.locator("form"), maxH: 760, callouts: [block("Contact details"), block("Look and feel")] },
  { name: "hours", url: "/admin/dv8/hours", area: null, maxH: 760, callouts: [byText("Every week"), byText("Special dates")] },
  { name: "tables", url: "/admin/dv8/tables", area: null, maxH: 760, callouts: [byText("Areas"), byText("Tables and areas")] },
  { name: "booking-type", url: TYPE ? `/admin/dv8/booking-types/${TYPE}` : "/admin/dv8/booking-types", area: null, maxH: 760, callouts: [(p) => p.locator("nav[aria-label=Sections]"), (p) => p.locator("aside").filter({ hasText: "What customers will get" })] },
  { name: "booking-rules", url: "/admin/dv8/rules", area: (p) => p.locator("form"), maxH: 760, callouts: [(p) => p.locator("label").filter({ hasText: "Take bookings online" }), block("Cancellations"), block("Busy times")] },
  { name: "payments", url: "/admin/dv8/payments", area: null, maxH: 520, callouts: [] },
  { name: "emails", url: "/admin/dv8/emails", area: null, maxH: 860, callouts: [block("Alerts to your team"), byText("Emails to guests")] },
  { name: "menus", url: "/admin/dv8/menus", area: null, maxH: 640, callouts: [] },
  { name: "extras", url: "/admin/dv8/extras", area: null, maxH: 640, callouts: [] },
  { name: "offers", url: "/admin/dv8/offers", area: null, maxH: 640, callouts: [] },
  { name: "customers", url: "/admin/customers", area: null, maxH: 640, callouts: [byText("Marketing list")] },
  { name: "booking-page", url: "/admin/dv8/booking-page", area: null, maxH: 860, callouts: [byText("Links to share"), byText("On your website")] },
  { name: "import", url: "/admin/dv8/import", area: null, maxH: 560, callouts: [] },
  { name: "reports", url: "/admin/reports", area: null, maxH: 760, callouts: [] },
  { name: "team", url: "/admin/staff", area: null, maxH: 640, callouts: [] },
  { name: "venues", url: "/admin/settings/venues", area: null, maxH: 520, callouts: [] },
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
];

const only = new Set(process.argv.slice(2));
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1.5 });
await ctx.addInitScript(() => {
  addEventListener("DOMContentLoaded", () => {
    const st = document.createElement("style");
    st.textContent = "nextjs-portal{display:none!important} .print\\:hidden.fixed{display:none!important}";
    document.head.appendChild(st);
  });
});
const page = await ctx.newPage();
page.setDefaultTimeout(60000);
await page.goto(`${BASE}/login`);
await page.fill("input[type=email]", process.env.HELP_EMAIL);
await page.fill("input[type=password]", process.env.HELP_PASSWORD);
await Promise.all([page.waitForURL((u) => !u.toString().includes("/login")), page.press("input[type=password]", "Enter")]);

for (const shot of SHOTS) {
  if (only.size && !only.has(shot.name)) continue;
  await page.goto(BASE + shot.url, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  await page.evaluate((swaps) => {
    for (const a of document.querySelectorAll('a[href="/hq"]')) a.remove();
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) for (const [a, b] of swaps) if (n.nodeValue.includes(a)) n.nodeValue = n.nodeValue.split(a).join(b);
    for (const el of document.querySelectorAll("input, textarea")) for (const [a, b] of swaps) if (el.value && el.value.includes(a)) el.value = el.value.split(a).join(b);
  }, SWAPS);

  // Numbered callouts drawn over the page, like the guide's text refers to them.
  const boxes = [];
  for (const [i, get] of shot.callouts.entries()) {
    const box = await get(page).boundingBox().catch(() => null);
    if (!box) {
      console.warn(`${shot.name}: callout ${i + 1} not found`);
      continue;
    }
    boxes.push({ ...box, n: i + 1 });
  }
  await page.evaluate((list) => {
    for (const b of list) {
      const ring = document.createElement("div");
      Object.assign(ring.style, { position: "absolute", left: `${b.x + scrollX - 5}px`, top: `${b.y + scrollY - 5}px`, width: `${b.width + 10}px`, height: `${b.height + 10}px`, border: "2.5px solid #1e2a4a", borderRadius: "10px", zIndex: 99998, pointerEvents: "none" });
      const tag = document.createElement("div");
      tag.textContent = String(b.n);
      Object.assign(tag.style, { position: "absolute", left: `${b.x + scrollX + b.width - 4}px`, top: `${b.y + scrollY - 16}px`, width: "24px", height: "24px", borderRadius: "999px", background: "#1e2a4a", color: "#fff", font: "700 13px/24px system-ui", textAlign: "center", boxShadow: "0 0 0 3px #fff", zIndex: 99999, pointerEvents: "none" });
      document.body.append(ring, tag);
    }
  }, boxes);

  // Crop: the area asked for (or the page under the top bar), down to its max height.
  const topbar = (await page.locator("div.sticky.top-0").first().boundingBox().catch(() => null))?.height ?? 0;
  let clip = { x: 0, y: topbar, width: 1440, height: shot.maxH };
  if (shot.area) {
    const a = await shot.area(page).first().boundingBox().catch(() => null);
    if (a) {
      const y = Math.max(topbar, a.y - 24);
      clip = { x: Math.max(0, a.x - 24), y, width: Math.min(1440, a.width + 48), height: Math.min(shot.maxH, a.y + a.height + 24 - y) };
    }
  }
  await page.screenshot({ path: path.join(OUT, `${shot.name}.jpg`), type: "jpeg", quality: 80, clip, fullPage: true });
  console.log(shot.name, boxes.length ? `${boxes.length} callouts` : "");
}
await browser.close();
