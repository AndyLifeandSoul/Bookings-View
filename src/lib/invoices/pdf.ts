import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { SELLER, fmtDate, fmtMoney, lineTotal, type InvoiceLine } from "./invoice";

export interface InvoicePdfInput {
  number: string;
  issuedOn: Date;
  dueOn: Date;
  periodStart: Date;
  periodEnd: Date;
  companyName: string;
  billingName: string | null;
  billingEmail: string | null;
  lines: InvoiceLine[];
  totalPence: number;
  notes: string | null;
  paymentText: string | null;
  paid?: boolean;
}

const INK = rgb(0.09, 0.09, 0.11);
const MUTED = rgb(0.45, 0.45, 0.5);
const ACCENT = rgb(0.06, 0.55, 0.48);
const RULE = rgb(0.88, 0.88, 0.9);

/** Splits text into lines that fit a width, keeping the writer's own line breaks. */
function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > width && line) {
        out.push(line);
        line = word;
      } else line = next;
    }
    out.push(line);
  }
  return out;
}

/** Only characters the built-in PDF fonts can draw (WinAnsi); anything else becomes "?". */
function safe(text: string): string {
  return text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/[^\x20-\x7E\xA0-\xFF£€\n]/g, "?");
}

/** An A4 invoice from Appright Ltd for Book Me In. */
export async function renderInvoicePdf(inv: InvoicePdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Invoice ${inv.number}`);
  doc.setAuthor(SELLER.name);
  const page: PDFPage = doc.addPage([595.28, 841.89]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const L = 50;
  const R = 545;
  let y = 790;
  const text = (t: string, x: number, yy: number, opts: { size?: number; f?: PDFFont; color?: ReturnType<typeof rgb>; right?: boolean } = {}) => {
    const size = opts.size ?? 10;
    const f = opts.f ?? font;
    const s = safe(t);
    const xx = opts.right ? x - f.widthOfTextAtSize(s, size) : x;
    page.drawText(s, { x: xx, y: yy, size, font: f, color: opts.color ?? INK });
  };

  text("Book Me In", L, y, { size: 18, f: bold, color: ACCENT });
  text("INVOICE", R, y, { size: 18, f: bold, right: true });
  y -= 18;
  text(SELLER.name, L, y, { f: bold });
  if (inv.paid) text("PAID", R, y, { size: 12, f: bold, color: ACCENT, right: true });
  for (const a of [...SELLER.address, SELLER.email]) {
    y -= 13;
    text(a, L, y, { color: MUTED });
  }

  y -= 34;
  const top = y;
  text("Bill to", L, y, { size: 9, f: bold, color: MUTED });
  y -= 15;
  text(inv.companyName, L, y, { f: bold });
  if (inv.billingName) {
    y -= 13;
    text(inv.billingName, L, y);
  }
  if (inv.billingEmail) {
    y -= 13;
    text(inv.billingEmail, L, y, { color: MUTED });
  }
  let my = top;
  for (const [k, v] of [
    ["Invoice number", inv.number],
    ["Date", fmtDate(inv.issuedOn)],
    ["Due", fmtDate(inv.dueOn)],
    ["Period", `${fmtDate(inv.periodStart)} to ${fmtDate(inv.periodEnd)}`],
  ]) {
    text(k, 330, my, { size: 9, color: MUTED });
    text(v, R, my, { size: 9, f: bold, right: true });
    my -= 15;
  }

  y = Math.min(y, my) - 30;
  page.drawRectangle({ x: L, y: y - 6, width: R - L, height: 22, color: rgb(0.96, 0.97, 0.97) });
  text("Description", L + 8, y, { size: 9, f: bold, color: MUTED });
  text("Qty", 380, y, { size: 9, f: bold, color: MUTED, right: true });
  text("Price", 460, y, { size: 9, f: bold, color: MUTED, right: true });
  text("Amount", R - 8, y, { size: 9, f: bold, color: MUTED, right: true });
  y -= 26;
  for (const l of inv.lines) {
    const rows = wrap(l.description, font, 10, 300);
    text(String(l.quantity), 380, y, { right: true });
    text(fmtMoney(l.unitPence), 460, y, { right: true });
    text(fmtMoney(lineTotal(l)), R - 8, y, { right: true });
    for (const r of rows) {
      text(r, L + 8, y);
      y -= 14;
    }
    y -= 6;
    page.drawLine({ start: { x: L, y: y + 8 }, end: { x: R, y: y + 8 }, thickness: 0.5, color: RULE });
  }
  y -= 8;
  text("Total", 460, y, { size: 12, f: bold, right: true });
  text(fmtMoney(inv.totalPence), R - 8, y, { size: 12, f: bold, right: true });

  y -= 40;
  for (const [title, body] of [
    ["Notes", inv.notes],
    ["How to pay", inv.paymentText],
  ] as const) {
    if (!body) continue;
    text(title, L, y, { size: 9, f: bold, color: MUTED });
    y -= 14;
    for (const r of wrap(body, font, 10, R - L)) {
      text(r, L, y);
      y -= 13;
    }
    y -= 12;
  }

  const foot = wrap(SELLER.footer, font, 8, R - L);
  let fy = 40 + foot.length * 10;
  for (const r of foot) {
    text(r, L, fy, { size: 8, color: MUTED });
    fy -= 10;
  }
  return doc.save();
}
