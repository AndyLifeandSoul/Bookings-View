import { SESv2Client, SendEmailCommand, type MessageTag } from "@aws-sdk/client-sesv2";

/**
 * BookMeIn's own email, through the Amazon SES API (region eu-west-2).
 *
 * Mail goes from bookings@bookmein.now under the venue's name, so guests see
 * "Venue Name <bookings@bookmein.now>". Replies come back through relay
 * addresses on the reply domain (see reply-tokens.ts and the staff app's
 * webhooks/inbound-email).
 *
 * Every send about a booking is tagged with it, and when
 * SES_CONFIGURATION_SET is set its bounces and complaints are published to
 * the bookmein-email-events topic, so we stop emailing a dead or
 * complaining address (see suppression.ts and webhooks/email-events).
 *
 * Settings (Railway variables, same values on both apps):
 *   AWS_SES_ACCESS_KEY_ID, AWS_SES_SECRET_ACCESS_KEY, AWS_SES_REGION
 *   SES_FROM_ADDRESS       default bookings@bookmein.now
 *   SES_REPLY_DOMAIN       default reply.bookmein.now
 *   SES_CONFIGURATION_SET  the configuration set that publishes events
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

export const sesFromAddress = () => process.env.SES_FROM_ADDRESS || "bookings@bookmein.now";
export const replyDomain = () => (process.env.SES_REPLY_DOMAIN || "reply.bookmein.now").toLowerCase();

/** A display name safe to put in a From header. */
export function displayName(name: string): string {
  return `"${name.replace(/["\\\r\n]/g, "").trim().slice(0, 70) || "Book Me In"}"`;
}

/** SES tag values allow only letters, numbers and _ - . @ */
function tags(bookingId?: string | null): MessageTag[] | undefined {
  if (!bookingId || !/^[a-z0-9]+$/i.test(bookingId)) return undefined;
  return [{ Name: "booking", Value: bookingId }];
}

export interface SesResult {
  ok: boolean;
  error?: string;
  messageId?: string;
}

export async function sendViaSes(params: {
  fromName: string;
  /** Defaults to SES_FROM_ADDRESS. */
  fromAddress?: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string | null;
  bookingId?: string | null;
  /** Files to attach, like an invoice PDF. */
  attachments?: { fileName: string; contentType: string; content: Uint8Array }[];
}): Promise<SesResult> {
  if (!sesConfigured()) return { ok: false, error: "Email isn't configured yet." };
  try {
    const res = await ses().send(
      new SendEmailCommand({
        FromEmailAddress: `${displayName(params.fromName)} <${params.fromAddress || sesFromAddress()}>`,
        Destination: { ToAddresses: [params.to] },
        ReplyToAddresses: params.replyTo ? [params.replyTo] : undefined,
        ConfigurationSetName: process.env.SES_CONFIGURATION_SET || undefined,
        EmailTags: tags(params.bookingId),
        Content: {
          Simple: {
            Subject: { Data: params.subject, Charset: "UTF-8" },
            Body: {
              Text: { Data: params.text, Charset: "UTF-8" },
              ...(params.html ? { Html: { Data: params.html, Charset: "UTF-8" } } : {}),
            },
            ...(params.attachments?.length
              ? {
                  Attachments: params.attachments.map((a) => ({
                    FileName: a.fileName,
                    ContentType: a.contentType,
                    RawContent: a.content,
                    ContentDisposition: "ATTACHMENT" as const,
                    ContentTransferEncoding: "BASE64" as const,
                  })),
                }
              : {}),
          },
        },
      }),
    );
    return { ok: true, messageId: res.MessageId };
  } catch (err) {
    return { ok: false, error: `SES: ${(err as Error)?.message ?? "send failed"}` };
  }
}

/** Sends an already-built MIME message (the relay uses this to keep attachments). */
export async function sendRawViaSes(params: { raw: Buffer; to: string; bookingId?: string | null }): Promise<SesResult> {
  if (!sesConfigured()) return { ok: false, error: "Email isn't configured yet." };
  try {
    const res = await ses().send(
      new SendEmailCommand({
        Destination: { ToAddresses: [params.to] },
        ConfigurationSetName: process.env.SES_CONFIGURATION_SET || undefined,
        EmailTags: tags(params.bookingId),
        Content: { Raw: { Data: params.raw } },
      }),
    );
    return { ok: true, messageId: res.MessageId };
  } catch (err) {
    return { ok: false, error: `SES: ${(err as Error)?.message ?? "send failed"}` };
  }
}
