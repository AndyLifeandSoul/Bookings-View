import { redirect } from "next/navigation";
import type { BusinessFeatures } from "./business-type";
import { getBusinessInfo } from "./get-business-type";

/**
 * For pages only some kinds of business use (tables, floor plan, menus):
 * anyone else is sent back to Settings rather than shown a page that does
 * nothing for them.
 */
export async function requireFeature(companyId: string, feature: keyof BusinessFeatures, back: string): Promise<void> {
  const info = await getBusinessInfo(companyId);
  if (!info.features[feature]) redirect(back);
}
