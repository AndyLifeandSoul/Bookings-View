import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";
import { getCurrentStaffSession } from "@/lib/auth/session";
import { isHqEmail } from "@/lib/hq/is-hq-email";
import { invoicePdf } from "@/lib/invoices/send";

/** An invoice PDF: for HQ, and for owners of the company it was sent to. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getCurrentStaffSession();
  const { id } = await params;
  if (!session || session.role !== "OWNER") return new NextResponse("Not found", { status: 404 });
  const inv = await asSystem("invoice", () => prisma.invoice.findUnique({ where: { id }, select: { companyId: true, status: true } }));
  const hq = isHqEmail(session.email) && !session.viewingAs;
  if (!inv || (!hq && (inv.companyId !== session.companyId || inv.status === "VOID"))) return new NextResponse("Not found", { status: 404 });
  const pdf = await invoicePdf(id);
  if (!pdf) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(Buffer.from(pdf.bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${pdf.number}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
