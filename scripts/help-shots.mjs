/**
 * Screenshots for the in-app guide (public/help/*.jpg), taken from the
 * demo venue on a local copy of the app. Run with the staff app on
 * http://localhost:3100 and the demo data loaded:
 *
 *   HELP_EMAIL=... HELP_PASSWORD=... node scripts/help-shots.mjs
 *
 * Text that would give away a real business or a test address is swapped
 * for the demo's before each picture.
 */
import { chromium } from "playwright";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const BASE = process.env.HELP_BASE || "http://localhost:3100";
const OUT = path.join(__dirname, "..", "public", "help");
const DAY = process.env.HELP_DAY || "2026-12-30";
const BOOKING = process.env.HELP_BOOKING || "bk_demo_6";
const TYPE = process.env.HELP_TYPE || "";

const SHOTS = [
  ["settings-home", "/admin/settings?venue=dv8"],
  ["support", "/support"],
  ["diary", `/staff/dv8/diary?date=${DAY}`],
  ["new-booking", `/staff/dv8/bookings/new?date=${DAY}`],
  ["booking", `/staff/dv8/bookings/${BOOKING}`],
  ["enquiries", "/staff/dv8/enquiries"],
  ["messages", "/admin/messages"],
  ["floor", "/staff/dv8/floor"],
  ["venue-profile", "/admin/dv8/details"],
  ["hours", "/admin/dv8/hours"],
  ["tables", "/admin/dv8/tables"],
  ["booking-type", TYPE ? `/admin/dv8/booking-types/${TYPE}` : "/admin/dv8/booking-types"],
  ["booking-rules", "/admin/dv8/rules"],
  ["payments", "/admin/dv8/payments"],
  ["emails", "/admin/dv8/emails"],
  ["menus", "/admin/dv8/menus"],
  ["extras", "/admin/dv8/extras"],
  ["offers", "/admin/dv8/offers"],
  ["customers", "/admin/customers"],
  ["booking-page", "/admin/dv8/booking-page"],
  ["import", "/admin/dv8/import"],
  ["reports", "/admin/reports"],
  ["team", "/admin/staff"],
  ["venues", "/admin/settings/venues"],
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
  ["Life &amp; Soul", "Copper Fox Group"],
];

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 });
  await ctx.addInitScript(() => {
    addEventListener("DOMContentLoaded", () => {
      const st = document.createElement("style");
      st.textContent = "nextjs-portal{display:none!important}";
      document.head.appendChild(st);
    });
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(120000);
  await page.goto(`${BASE}/login`);
  await page.fill("input[type=email]", process.env.HELP_EMAIL);
  await page.fill("input[type=password]", process.env.HELP_PASSWORD);
  await Promise.all([page.waitForURL((u) => !u.toString().includes("/login")), page.press("input[type=password]", "Enter")]);

  for (const [name, url] of SHOTS) {
    await page.goto(BASE + url, { waitUntil: "networkidle" });
    await page.waitForTimeout(800);
    await page.evaluate((swaps) => {
      // The guide is for venues: HQ's own link isn't something they have.
      for (const a of document.querySelectorAll('a[href="/hq"]')) a.remove();
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) for (const [a, b] of swaps) if (n.nodeValue.includes(a)) n.nodeValue = n.nodeValue.split(a).join(b);
      for (const el of document.querySelectorAll("input, textarea")) for (const [a, b] of swaps) if (el.value && el.value.includes(a)) el.value = el.value.split(a).join(b);
    }, SWAPS);
    await page.screenshot({ path: path.join(OUT, `${name}.jpg`), type: "jpeg", quality: 78 });
    console.log(name);
  }
  await browser.close();
})();
