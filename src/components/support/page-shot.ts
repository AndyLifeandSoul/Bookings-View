"use client";

/**
 * A picture of the page someone was on when they pressed Help, kept for a
 * while in this tab so a request can include it ("Send a screenshot of the
 * page you were on"). Never sent unless they leave the box ticked.
 */
const KEY = "bmi-help-shot";
const MAX_AGE = 30 * 60 * 1000;

export async function captureCurrentPage(): Promise<void> {
  try {
    if (location.pathname.startsWith("/help") || location.pathname.startsWith("/support")) return;
    const { domToJpeg } = await import("modern-screenshot");
    const shot = await Promise.race([
      domToJpeg(document.body, {
        quality: 0.7,
        scale: Math.min(1, 1600 / window.innerWidth),
        width: window.innerWidth,
        height: Math.min(document.body.scrollHeight, window.innerHeight * 1.5),
        // Only what's on screen: a big diary has thousands of cells off to the side.
        filter: (n) => {
          if (!(n instanceof Element)) return true;
          if (n instanceof HTMLElement && n.dataset.noShot !== undefined) return false;
          const r = n.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) return true;
          return r.bottom >= 0 && r.right >= 0 && r.top <= window.innerHeight * 1.5 && r.left <= window.innerWidth;
        },
      }),
      // Help should open straight away: if the picture takes longer, go without it.
      new Promise<null>((r) => setTimeout(() => r(null), 1500)),
    ]);
    if (shot) sessionStorage.setItem(KEY, JSON.stringify({ shot, path: location.pathname, at: Date.now() }));
  } catch {
    // A picture is a nice-to-have: never stop someone reaching Help.
  }
}

export function lastPageShot(): { shot: string; path: string } | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as { shot: string; path: string; at: number } | null;
    return v && Date.now() - v.at < MAX_AGE ? v : null;
  } catch {
    return null;
  }
}
