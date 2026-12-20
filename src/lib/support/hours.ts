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
