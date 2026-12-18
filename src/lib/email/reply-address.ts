import { randomBytes } from "node:crypto";
import { replyDomain } from "./ses";

/**
 * The relay address format (see reply-tokens.ts). No database here, so it
 * can be checked on its own.
 *
 * The same file lives in both repos (lifeandsoul-bookings and
 * Bookings-View); keep them identical.
 */

const ALPHABET = "abcdefghijklmnopqrstuvwxyz234567";

export function newReplyToken(): string {
  const bytes = randomBytes(15);
  let bits = 0;
  let value = 0;
  let out = "";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return out; // 24 characters
}

export const customerReplyAddress = (token: string) => `c-${token}@${replyDomain()}`;
export const venueReplyAddress = (token: string) => `v-${token}@${replyDomain()}`;

/**
 * Which relay address this is, or null when it isn't one of ours. Case and
 * display names don't matter (some mail systems change case).
 */
export function parseReplyAddress(address: string): { side: "c" | "v"; token: string } | null {
  const bare = address.trim().replace(/^.*<|>.*$/g, "").toLowerCase();
  const m = /^([cv])-([a-z2-7]{24})@(.+)$/.exec(bare);
  if (!m || m[3] !== replyDomain()) return null;
  return { side: m[1] as "c" | "v", token: m[2] };
}
