import { cookies } from "next/headers";
import type { LiveSession } from "@/lib/auth/session";
import { activeVenuesFor } from "@/lib/staff/venue-access";

/** The cookie that remembers which venue's settings were last open, so Settings comes back to it. */
export const SETTINGS_VENUE_COOKIE = "bmi_settings_venue";

/**
 * Which venue Settings is showing: the one asked for, else the last one
 * opened, else the first. Only ever one the login can reach.
 */
export async function pickSettingsVenue(session: LiveSession, asked?: string | null) {
  const venues = await activeVenuesFor(session);
  const remembered = (await cookies()).get(SETTINGS_VENUE_COOKIE)?.value;
  const venue = venues.find((v) => v.slug === asked) ?? venues.find((v) => v.slug === remembered) ?? venues[0] ?? null;
  return { venue, venues };
}
