#!/usr/bin/env node
/**
 * Signs in as an owner of two different companies and checks neither can
 * see or reach the other's data, by any page, export or direct address.
 *
 *   BASE=http://localhost:3100 \
 *   A_EMAIL=... A_PASSWORD=... A_SEES="DV8 Test" A_SLUG=dv8 A_BOOKING=<id> \
 *   B_EMAIL=... B_PASSWORD=... B_SEES="Test Studio" B_SLUG=test-studio B_BOOKING=<id> \
 *   node scripts/check-company-isolation.mjs
 *
 * *_SEES is text only that company's pages show (a venue name, a guest's
 * name), *_SLUG one of its venues and *_BOOKING one of its bookings. Needs
 * Playwright. Passwords come from the environment, never this file.
 * Exits 1 on any leak.
 */
import { createRequire } from "node:module";

// require() rather than import, so a global install found via NODE_PATH works too.
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.BASE ?? "http://localhost:3100";
const side = (p) => ({
  email: process.env[`${p}_EMAIL`],
  password: process.env[`${p}_PASSWORD`],
  sees: (process.env[`${p}_SEES`] ?? "").split("|").filter(Boolean),
  slug: process.env[`${p}_SLUG`],
  booking: process.env[`${p}_BOOKING`],
});
const A = side("A");
const B = side("B");
for (const [n, s] of [["A", A], ["B", B]]) {
  if (!s.email || !s.password || !s.sees.length || !s.slug || !s.booking) {
    console.error(`Set ${n}_EMAIL, ${n}_PASSWORD, ${n}_SEES, ${n}_SLUG and ${n}_BOOKING.`);
    process.exit(2);
  }
}

const LIST_PAGES = [
  "/admin", "/admin/settings", "/admin/diary", "/admin/enquiries", "/admin/bookings?dateFrom=2020-01-01",
  "/admin/customers", "/admin/reports?period=next30", "/admin/reports/payments", "/admin/messages", "/admin/staff",
];
let failures = 0;
const fail = (msg) => { failures++; console.log(`  LEAK  ${msg}`); };
const ok = (msg) => console.log(`  ok    ${msg}`);

async function check(me, other, label) {
  console.log(`\n${label}: signed in as ${me.email}`);
  const browser = await chromium.launch();
  const page = await (await browser.newContext()).newPage();
  page.setDefaultTimeout(90000);
  await page.goto(`${BASE}/login`);
  await page.fill("input[type=email], input[name=email]", me.email);
  await page.fill("input[type=password]", me.password);
  await Promise.all([page.waitForURL((u) => !u.toString().includes("/login")), page.press("input[type=password]", "Enter")]);

  for (const path of LIST_PAGES) {
    await page.goto(BASE + path);
    const text = await page.locator("body").innerText();
    const seen = other.sees.filter((t) => text.includes(t));
    seen.length ? fail(`${path} shows ${seen.join(", ")}`) : ok(path);
  }

  const direct = [
    [`/admin/${other.slug}/details`, "other venue's settings"],
    [`/admin/${other.slug}/hours`, "other venue's hours"],
    [`/admin/customers/b/${other.booking}`, "other company's guest"],
    [`/staff/${other.slug}/diary`, "other venue's diary"],
    [`/staff/${other.slug}/bookings/${other.booking}`, "other company's booking"],
  ];
  for (const [path, what] of direct) {
    const res = await page.goto(BASE + path);
    const text = await page.locator("body").innerText();
    const landed = new URL(page.url()).pathname;
    const reached = res.status() < 400 && landed.includes(other.slug);
    const seen = other.sees.filter((t) => text.includes(t));
    reached || seen.length ? fail(`${what} (${path}) reachable${seen.length ? `, shows ${seen.join(", ")}` : ""}`) : ok(`${what} refused`);
  }

  for (const path of ["/api/admin/customers-export", "/api/admin/payments-export?from=2020-01-01&to=2030-12-31", `/api/admin/${other.slug}/marketing-export`]) {
    const res = await page.request.get(BASE + path);
    const body = res.ok() ? await res.text() : "";
    const seen = other.sees.filter((t) => body.includes(t));
    seen.length ? fail(`${path} contains ${seen.join(", ")}`) : ok(`${path} (${res.status()})`);
  }
  await browser.close();
}

await check(A, B, "Company A");
await check(B, A, "Company B");
console.log(failures ? `\n${failures} leak(s) found.` : "\nNo leaks: each company only sees its own data.");
process.exit(failures ? 1 : 0);
