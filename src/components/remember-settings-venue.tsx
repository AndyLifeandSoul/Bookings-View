"use client";

import { useEffect } from "react";

/** Remembers the venue whose settings are open, so Settings opens on it next time. */
export function RememberSettingsVenue({ slug }: { slug: string }) {
  useEffect(() => {
    document.cookie = `bmi_settings_venue=${encodeURIComponent(slug)}; path=/admin; max-age=31536000; samesite=lax`;
  }, [slug]);
  return null;
}
