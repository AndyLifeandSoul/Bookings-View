import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isSnsUrl, snsStringToSign, verifySnsMessage, type SnsMessage } from "../sns";

const dir = join(__dirname, "fixtures");
const key = readFileSync(join(dir, "sns-test-key.pem"), "utf8");
const cert = readFileSync(join(dir, "sns-test-cert.pem"), "utf8");
const CERT_URL = "https://sns.eu-west-1.amazonaws.com/SimpleNotificationService-test.pem";

function signed(m: Omit<SnsMessage, "Signature">): SnsMessage {
  const full = { ...m, Signature: "" } as SnsMessage;
  full.Signature = createSign("RSA-SHA256").update(snsStringToSign(full), "utf8").sign(key, "base64");
  return full;
}

const base = {
  Type: "Notification",
  MessageId: "m1",
  TopicArn: "arn:aws:sns:eu-west-1:1:inbound",
  Message: '{"notificationType":"Received"}',
  Timestamp: "2026-12-18T12:00:00.000Z",
  SignatureVersion: "2",
  SigningCertURL: CERT_URL,
};

describe("SNS messages", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("only trusts Amazon SNS addresses", () => {
    expect(isSnsUrl(CERT_URL)).toBe(true);
    expect(isSnsUrl("https://sns.eu-west-1.amazonaws.com.evil.example/x.pem")).toBe(false);
    expect(isSnsUrl("http://sns.eu-west-1.amazonaws.com/x.pem")).toBe(false);
    expect(isSnsUrl("https://evil.example/x.pem")).toBe(false);
  });

  it("accepts a correctly signed message and refuses a changed one", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(cert)));
    const m = signed(base);
    expect(await verifySnsMessage(m)).toBe(true);
    expect(await verifySnsMessage({ ...m, Message: '{"notificationType":"Received","x":1}' })).toBe(false);
  });

  it("refuses a certificate from anywhere but Amazon", async () => {
    const fetchSpy = vi.fn(async () => new Response(cert));
    vi.stubGlobal("fetch", fetchSpy);
    const m = signed({ ...base, SigningCertURL: "https://evil.example/cert.pem" });
    expect(await verifySnsMessage(m)).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
