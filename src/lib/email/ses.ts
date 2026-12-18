import { createHmac, timingSafeEqual } from "node:crypto";
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";

/**
 * BookMeIn's own email, through Amazon SES. Used for every company except
 * the one on its own Microsoft 365 (Life & Soul, see send.ts).
 *
 * Mail goes from bookings@bookmein.now under the venue's name, so guests
 * see "Venue Name <bookings@bookmein.now>". When the email is about a
 * booking, its reply address is unique to that booking on the reply domain
 * (r-<booking id>.<signature>@reply.bookmein.now). SES receives the reply
 * and passes it to the staff app (api/webhooks/ses-inbound), which files it
 * in the booking's Messages tab and forwards a copy to the venue's own
 * inbox. The signature stops anyone making up a reply address for a
 * booking that isn't theirs.
 *
 * Settings (Railway variables, same values on both apps):
 *   AWS_SES_ACCESS_KEY_ID, AWS_SES_SECRET_ACCESS_KEY, AWS_SES_REGION
 *   SES_FROM_ADDRESS     default bookings@bookmein.now
 *   SES_REPLY_DOMAIN     default reply.bookmein.now
 *   REPLY_ADDRESS_SECRET any long random text; without it, replies go
 *                        straight to the venue's own email instead
 *
 * The same file lives in both repos (lifeandsoul-bookings and
 * Bookings-View); keep them identical.
 */

export function sesConfigured(): boolean {
  return !!(process.env.AWS_SES_ACCESS_KEY_ID && process.env.AWS_SES_SECRET_ACCESS_KEY && process.env.AWS_SES_REGION);
}

let client: SESv2Client | null = null;
function ses(): SESv2Client {
  client ??= new SESv2Client({
    region: process.env.AWS_SES_REGION,
    credentials: {
      accessKeyId: process.env.AWS_SES_ACCESS_KEY_ID!,
      secretAccessKey: process.env.AWS_SES_SECRET_ACCESS_KEY!,
    },
  });
  return client;
}

const fromAddress = () => process.env.SES_FROM_ADDRESS || "bookings@bookmein.now";
const replyDomain = () => (process.env.SES_REPLY_DOMAIN || "reply.bookmein.now").toLowerCase();

function signature(bookingId: string, secret: string): string {
  return createHmac("sha256", secret).update(`reply:${bookingId}`).digest("hex").slice(0, 16);
}

/** The reply address for one booking, or null when reply routing isn't set up. */
export function replyAddressFor(bookingId: string): string | null {
  const secret = process.env.REPLY_ADDRESS_SECRET;
  if (!secret || !/^[a-z0-9]+$/i.test(bookingId)) return null;
  return `r-${bookingId}.${signature(bookingId, secret)}@${replyDomain()}`;
}

/**
 * The booking a reply address belongs to, or null when it isn't one of
 * ours or its signature is wrong. Case doesn't matter (some mail systems
 * change it).
 */
export function bookingIdFromReplyAddress(address: string): string | null {
  const secret = process.env.REPLY_ADDRESS_SECRET;
  if (!secret) return null;
  const m = /^r-([a-z0-9]+)\.([a-f0-9]{16})@(.+)$/i.exec(address.trim().replace(/^.*<|>.*$/g, ""));
  if (!m || m[3].toLowerCase() !== replyDomain()) return null;
  const id = m[1].toLowerCase();
  const given = Buffer.from(m[2].toLowerCase());
  const want = Buffer.from(signature(id, secret));
  return given.length === want.length && timingSafeEqual(given, want) ? id : null;
}

/** A display name safe to put in a From header. */
function displayName(name: string): string {
  return `"${name.replace(/["\\\r\n]/g, "").trim().slice(0, 70) || "BookMeIn"}"`;
}

export async function sendViaSes(params: {
  fromName: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    await ses().send(
      new SendEmailCommand({
        FromEmailAddress: `${displayName(params.fromName)} <${fromAddress()}>`,
        Destination: { ToAddresses: [params.to] },
        ReplyToAddresses: params.replyTo ? [params.replyTo] : undefined,
        ConfigurationSetName: process.env.SES_CONFIGURATION_SET || undefined,
        Content: {
          Simple: {
            Subject: { Data: params.subject, Charset: "UTF-8" },
            Body: {
              Text: { Data: params.text, Charset: "UTF-8" },
              ...(params.html ? { Html: { Data: params.html, Charset: "UTF-8" } } : {}),
            },
          },
        },
      }),
    );
    return { ok: true };
  } catch (err) {
    return { ok: false, error: `SES: ${(err as Error)?.message ?? "send failed"}` };
  }
}
