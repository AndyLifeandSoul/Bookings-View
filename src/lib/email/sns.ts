import { createVerify } from "node:crypto";

/**
 * Checking that a message really came from Amazon SNS (the service SES uses
 * to hand over received email), by its signature, before trusting a word
 * of it. Follows Amazon's documented signing scheme: the certificate must
 * come from an sns.<region>.amazonaws.com address, and the signed text is
 * a fixed list of the message's fields.
 */
export interface SnsMessage {
  Type: "Notification" | "SubscriptionConfirmation" | "UnsubscribeConfirmation" | string;
  MessageId: string;
  TopicArn: string;
  Message: string;
  Timestamp: string;
  SignatureVersion: string;
  Signature: string;
  SigningCertURL: string;
  Subject?: string;
  SubscribeURL?: string;
  Token?: string;
}

const certCache = new Map<string, string>();

/** True only for an https address on an Amazon SNS host. */
export function isSnsUrl(raw: string | undefined): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && /^sns\.[a-z0-9-]+\.amazonaws\.com(\.cn)?$/.test(u.hostname);
  } catch {
    return false;
  }
}

/** The text Amazon signed, built from the message's fields in its fixed order. */
export function snsStringToSign(m: SnsMessage): string {
  const fields =
    m.Type === "Notification"
      ? ["Message", "MessageId", ...(m.Subject !== undefined ? ["Subject"] : []), "Timestamp", "TopicArn", "Type"]
      : ["Message", "MessageId", "SubscribeURL", "Timestamp", "Token", "TopicArn", "Type"];
  return fields.map((f) => `${f}\n${(m as unknown as Record<string, string>)[f]}\n`).join("");
}

export async function verifySnsMessage(m: SnsMessage): Promise<boolean> {
  if (!m || !m.Signature || !isSnsUrl(m.SigningCertURL) || !m.SigningCertURL.endsWith(".pem")) return false;
  let cert = certCache.get(m.SigningCertURL);
  if (!cert) {
    const res = await fetch(m.SigningCertURL);
    if (!res.ok) return false;
    cert = await res.text();
    if (!cert.includes("BEGIN CERTIFICATE")) return false;
    certCache.set(m.SigningCertURL, cert);
  }
  const algorithm = m.SignatureVersion === "2" ? "RSA-SHA256" : m.SignatureVersion === "1" ? "RSA-SHA1" : null;
  if (!algorithm) return false;
  try {
    return createVerify(algorithm).update(snsStringToSign(m), "utf8").verify(cert, m.Signature, "base64");
  } catch {
    return false;
  }
}
