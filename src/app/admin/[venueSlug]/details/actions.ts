"use server";

import { sniffImageType } from "@/lib/images/sniff";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/client";
import { requireAdminSession } from "@/lib/admin/require-admin-session";
import type { ActionResult } from "@/components/action-form";
import { adminVenueById } from "@/lib/admin/require-admin-venue";

/** venueId comes from a hidden form field, same pattern as every other admin actions.ts, see booking-types/actions.ts's resolveVenue() doc comment. */
async function resolveVenue(formData: FormData): Promise<{ id: string; slug: string } | { error: string }> {
  const venueId = String(formData.get("venueId") ?? "").trim();
  if (!venueId) return { error: "Missing venue." };
  const venue = await adminVenueById(venueId);
  if (!venue) return { error: "Unknown venue." };
  return venue;
}

type Section = "profile" | "rules" | "payments" | "alerts" | "tracking";
const SECTIONS: Section[] = ["profile", "rules", "payments", "alerts", "tracking"];

/**
 * Saves one settings page's worth of venue fields. Each page sends a hidden
 * "section" naming which fields it holds, so saving one page never touches
 * another page's fields (a tick box missing from a form would otherwise
 * read as "off").
 */
export async function updateVenueDetails(formData: FormData): Promise<ActionResult> {
  const session = await requireAdminSession();
  const venue = await resolveVenue(formData);
  if ("error" in venue) return venue;
  const section = String(formData.get("section") ?? "") as Section;
  if (!SECTIONS.includes(section)) return { error: "Missing settings section." };

  const intOrNull = (key: string, label: string, min: number, max: number): number | null | { error: string } => {
    const raw = String(formData.get(key) ?? "").trim();
    if (raw === "") return null;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < min || n > max) return { error: `${label} must be a whole number from ${min} to ${max}, or left blank.` };
    return n;
  };
  let data: Record<string, unknown> = {};

  if (section === "profile") {
    const name = String(formData.get("name") ?? "").trim();
    if (!name) return { error: "Name is required." };
    const address = String(formData.get("address") ?? "").trim() || null;
    const phone = String(formData.get("phone") ?? "").trim() || null;
    const email = String(formData.get("email") ?? "").trim() || null;
    if (email && !email.includes("@")) return { error: "Email doesn't look valid." };

    // Logo: an uploaded image file, stored as bytes in the DB and served by the
    // customer app at /api/venue-logo/[slug]. A newly chosen file replaces the
    // current logo and takes precedence over the remove checkbox; "removeLogo"
    // with no new file clears it; neither leaves the current logo untouched.
    // logoUrl is a legacy hosted-URL fallback, so it is not written here.
    const removeLogo = formData.get("removeLogo") === "on";
    const logoEntry = formData.get("logo");
    const hasUpload = logoEntry != null && typeof logoEntry !== "string" && logoEntry.size > 0;
    let logoData: { logoImage?: Uint8Array<ArrayBuffer> | null; logoImageType?: string | null } = {};
    if (hasUpload) {
      const file = logoEntry as File;
      if (file.size > 2 * 1024 * 1024) return { error: "Logo image must be 2MB or smaller." };
      // Type read from the file itself, not the browser's label (audit H5).
      // SVG isn't accepted: it can carry script that would run on the guest site.
      const bytes = new Uint8Array(await file.arrayBuffer());
      const type = sniffImageType(bytes);
      if (!type) return { error: "Logo must be a PNG, JPG, WEBP or GIF image. SVG files aren't accepted; export it as a PNG." };
      logoData = { logoImage: bytes, logoImageType: type };
    } else if (removeLogo) {
      logoData = { logoImage: null, logoImageType: null };
    }

    // Header photo for the booking page, same handling as the logo.
    const removeHeader = formData.get("removeHeaderImage") === "on";
    const headerEntry = formData.get("headerImage");
    const hasHeader = headerEntry != null && typeof headerEntry !== "string" && headerEntry.size > 0;
    let headerData: { headerImage?: Uint8Array<ArrayBuffer> | null; headerImageType?: string | null } = {};
    if (hasHeader) {
      const file = headerEntry as File;
      if (file.size > 5 * 1024 * 1024) return { error: "The header photo must be 5MB or smaller." };
      const bytes = new Uint8Array(await file.arrayBuffer());
      const type = sniffImageType(bytes);
      if (type !== "image/png" && type !== "image/jpeg" && type !== "image/webp") return { error: "The header photo must be a JPG, PNG or WEBP image." };
      headerData = { headerImage: bytes, headerImageType: type };
    } else if (removeHeader) {
      headerData = { headerImage: null, headerImageType: null };
    }

    // Header photo framing, sent only when there's a photo to frame.
    const framing: Record<string, number> = {};
    for (const [key, lo, hi] of [["headerPosX", 0, 100], ["headerPosY", 0, 100], ["headerZoom", 100, 300], ["headerDim", 0, 80]] as const) {
      if (!formData.has(key)) continue;
      const n = Math.round(Number(formData.get(key)));
      if (Number.isFinite(n)) framing[key] = Math.min(hi, Math.max(lo, n));
    }

    const brandColorRaw = String(formData.get("brandColorHex") ?? "").trim();
    if (brandColorRaw && !/^#[0-9a-fA-F]{6}$/.test(brandColorRaw)) return { error: 'Brand colour must be a 6-digit hex code like "#7c3aed".' };

    const googleReviewUrl = String(formData.get("googleReviewUrl") ?? "").trim() || null;
    if (googleReviewUrl && !/^https:\/\/\S+$/.test(googleReviewUrl)) return { error: "The Google review link should start with https://" };

    data = {
      name,
      address,
      phone,
      email,
      brandColorHex: brandColorRaw || null,
      tagline: String(formData.get("tagline") ?? "").trim().slice(0, 90) || null,
      googleReviewUrl,
      ...logoData,
      ...headerData,
      ...framing,
    };
  }

  if (section === "rules") {
    const bookingCodeRaw = String(formData.get("bookingCode") ?? "").trim().toUpperCase();
    const bookingCode = bookingCodeRaw || null;
    if (bookingCode && !/^[A-Z0-9]{2,8}$/.test(bookingCode)) {
      return { error: 'The booking reference must be 2 to 8 letters or numbers, like "DV8" or "BB".' };
    }
    if (bookingCode) {
      const clash = await prisma.venue.findFirst({ where: { bookingCode, id: { not: venue.id } }, select: { name: true } });
      if (clash) return { error: `The booking reference "${bookingCode}" is already used by ${clash.name}.` };
    }
    const maxArrivals = intOrNull("maxArrivalsPer30Min", "Most bookings arriving together", 1, 2000);
    if (maxArrivals && typeof maxArrivals === "object") return maxArrivals;
    const maxCovers = intOrNull("maxCoversPer30Min", "Most guests arriving together", 1, 2000);
    if (maxCovers && typeof maxCovers === "object") return maxCovers;
    const refundHours = intOrNull("refundCutoffHours", "Free cancellation hours", 0, 720);
    if (refundHours && typeof refundHours === "object") return refundHours;
    data = {
      bookingCode,
      maxArrivalsPer30Min: maxArrivals as number | null,
      maxCoversPer30Min: maxCovers as number | null,
      ...(refundHours != null ? { refundCutoffHours: refundHours as number } : {}),
      onlineBookingLive: formData.get("onlineBookingLive") === "on",
    };
  }

  if (section === "payments") {
    if (session.role !== "OWNER") return { error: "Only owners can change payment settings." };
    const accountId = String(formData.get("paymentAccountId") ?? "") || null;
    if (accountId && !(await prisma.paymentAccount.findFirst({ where: { id: accountId, companyId: session.companyId }, select: { id: true } }))) {
      return { error: "That payment account no longer exists." };
    }
    data = { paymentAccountId: accountId, legalEntityName: String(formData.get("legalEntityName") ?? "").trim().slice(0, 120) || null };
  }

  if (section === "alerts") {
    const notificationEmail = String(formData.get("notificationEmail") ?? "").trim() || null;
    if (notificationEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(notificationEmail)) return { error: "The alert email doesn't look valid." };
    data = {
      notificationEmail,
      notifyOnNewBooking: formData.get("notifyOnNewBooking") === "on",
      notifyOnEnquiry: formData.get("notifyOnEnquiry") === "on",
      notifyOnCancellation: formData.get("notifyOnCancellation") === "on",
      dailyDigest: formData.get("dailyDigest") === "on",
    };
  }

  if (section === "tracking") {
    const ga4MeasurementId = String(formData.get("ga4MeasurementId") ?? "").trim().toUpperCase() || null;
    if (ga4MeasurementId && !/^G-[A-Z0-9]{4,16}$/.test(ga4MeasurementId)) return { error: "The Google Analytics ID should look like G-ABC123XYZ." };
    const metaPixelId = String(formData.get("metaPixelId") ?? "").trim() || null;
    if (metaPixelId && !/^\d{6,20}$/.test(metaPixelId)) return { error: "The Meta pixel ID should be numbers only." };
    data = { ga4MeasurementId, metaPixelId };
  }

  await prisma.venue.update({ where: { id: venue.id }, data });

  for (const page of ["details", "rules", "payments", "emails", "booking-page"]) revalidatePath(`/admin/${venue.slug}/${page}`);
  revalidatePath("/admin/settings");
}
