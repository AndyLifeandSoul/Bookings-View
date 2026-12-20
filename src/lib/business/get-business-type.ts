import { cache } from "react";
import { prisma } from "@/lib/db/client";
import { businessInfo, type BusinessType, type BusinessTypeInfo } from "./business-type";

/** The company's business type, once per request. Unknown companies are hospitality. */
export const getBusinessType = cache(async (companyId: string): Promise<BusinessType> => {
  const c = await prisma.company.findUnique({ where: { id: companyId }, select: { businessType: true } });
  return c?.businessType ?? "HOSPITALITY";
});

export async function getBusinessInfo(companyId: string): Promise<BusinessTypeInfo> {
  return businessInfo(await getBusinessType(companyId));
}

/** The business type of the company that owns a venue. */
export const getVenueBusinessType = cache(async (venueId: string): Promise<BusinessType> => {
  const v = await prisma.venue.findUnique({ where: { id: venueId }, select: { company: { select: { businessType: true } } } });
  return v?.company.businessType ?? "HOSPITALITY";
});
