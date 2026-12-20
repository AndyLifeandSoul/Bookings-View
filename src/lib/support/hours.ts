/**
 * Support hours (Andy, Dec 2026): live chat Monday to Friday 10:30 to
 * 15:30, email support 7 days a week 8am to 5pm, UK time. Pure.
 */
export const SUPPORT_HOURS_TEXT = "Online chat available Monday to Friday 10:30am to 3:30pm. Email support provided 7 days a week 8am to 5pm.";

function londonParts(now: Date): { weekday: number; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { weekday, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

/** The time in London as a fake-UTC date, so the hour and minute can be read with getUTC*. */
function londonWall(now: Date): Date {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(now);
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return new Date(Date.UTC(g("year"), g("month") - 1, g("day"), g("hour") % 24, g("minute")));
}

/** Turns a London wall-clock time (as fake UTC) back into the real instant. */
function fromLondonWall(wall: Date): Date {
  // London is UTC or UTC+1: try both and keep the one that reads back the same.
  for (const offset of [0, 1]) {
    const guess = new Date(wall.getTime() - offset * 3600_000);
    if (londonWall(guess).getTime() === wall.getTime()) return guess;
  }
  return wall;
}

export const URGENCIES = [
  { key: "TRADING", label: "Stopping us trading" },
  { key: "TODAY", label: "Needs sorting today" },
  { key: "WHENEVER", label: "No rush" },
] as const;
export type Urgency = (typeof URGENCIES)[number]["key"];

const OPEN = 8 * 60;
const CLOSE = 17 * 60;

/**
 * When to promise a reply, from email support hours (8am to 5pm UK, every
 * day). Stopping them trading: within an hour while open, else 9am. Today:
 * by 5pm if asked before 1pm, else noon the next day. No rush: by 5pm the
 * next day.
 */
export function replyByFor(urgency: Urgency, now: Date): Date {
  const w = londonWall(now);
  const mins = w.getUTCHours() * 60 + w.getUTCMinutes();
  const day = new Date(Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate()));
  const at = (dayOffset: number, minutes: number) => fromLondonWall(new Date(day.getTime() + dayOffset * 86_400_000 + minutes * 60_000));
  const open = mins >= OPEN && mins < CLOSE;
  if (urgency === "TRADING") {
    if (open) return new Date(Math.min(now.getTime() + 3600_000, at(0, CLOSE).getTime()));
    return mins < OPEN ? at(0, OPEN + 60) : at(1, OPEN + 60);
  }
  if (urgency === "TODAY") {
    if (mins < OPEN) return at(0, CLOSE);
    if (mins < 13 * 60) return at(0, CLOSE);
    return at(1, 12 * 60);
  }
  return mins < OPEN ? at(0, CLOSE) : at(1, CLOSE);
}

/** "09:00" today, or "Mon 09:00" on another day. */
export function replyByLabel(replyBy: Date, now: Date): string {
  const time = replyBy.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
  const sameDay = londonWall(replyBy).toISOString().slice(0, 10) === londonWall(now).toISOString().slice(0, 10);
  if (sameDay) return time;
  const tomorrow = londonWall(new Date(now.getTime() + 86_400_000)).toISOString().slice(0, 10) === londonWall(replyBy).toISOString().slice(0, 10);
  return tomorrow ? `tomorrow ${time}` : `${replyBy.toLocaleDateString("en-GB", { weekday: "short", timeZone: "Europe/London" })} ${time}`;
}

/** Inside chat hours: Monday to Friday, 10:30 to 15:30 UK time. */
export function withinChatHours(now: Date): boolean {
  const { weekday, minutes } = londonParts(now);
  return weekday >= 1 && weekday <= 5 && minutes >= 10 * 60 + 30 && minutes < 15 * 60 + 30;
}

/** Chat opens only when HQ has switched itself online and it's within chat hours. */
export function chatAvailable(chatOnline: boolean, now: Date): boolean {
  return chatOnline && withinChatHours(now);
}

/** Someone at HQ has had Support open in the last two minutes, so a new chat message will be seen without an email. */
export function hqWatching(hqSeenAt: Date | null, now: Date): boolean {
  return !!hqSeenAt && now.getTime() - hqSeenAt.getTime() < 2 * 60 * 1000;
}

export const TOPICS = [
  { key: "PROBLEM", label: "Something isn't working" },
  { key: "QUESTION", label: "A question" },
  { key: "CHANGE", label: "A change or set-up request" },
  { key: "BILLING", label: "Billing" },
] as const;
export type Topic = (typeof TOPICS)[number]["key"];
export const topicLabel = (k: string) => TOPICS.find((t) => t.key === k)?.label ?? k;

export const STATUS_LABEL: Record<string, string> = { OPEN: "Open", WAITING: "Waiting on you", RESOLVED: "Resolved" };
