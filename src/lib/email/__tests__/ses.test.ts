import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { bookingIdFromReplyAddress, replyAddressFor } from "../ses";

describe("booking reply addresses", () => {
  beforeEach(() => {
    process.env.REPLY_ADDRESS_SECRET = "test-secret-123";
    delete process.env.SES_REPLY_DOMAIN;
  });
  afterEach(() => {
    delete process.env.REPLY_ADDRESS_SECRET;
  });

  it("round-trips a booking id", () => {
    const a = replyAddressFor("cmxt9ga0w0000ww7dv0lwwyq6")!;
    expect(a).toMatch(/^r-cmxt9ga0w0000ww7dv0lwwyq6\.[a-f0-9]{16}@reply\.bookmein\.now$/);
    expect(bookingIdFromReplyAddress(a)).toBe("cmxt9ga0w0000ww7dv0lwwyq6");
  });

  it("copes with a display name and different capitals", () => {
    const a = replyAddressFor("cmxt9ga0w0000ww7dv0lwwyq6")!;
    expect(bookingIdFromReplyAddress(`"Venue" <${a.toUpperCase()}>`)).toBe("cmxt9ga0w0000ww7dv0lwwyq6");
  });

  it("refuses a made-up or altered address", () => {
    const a = replyAddressFor("cmxt9ga0w0000ww7dv0lwwyq6")!;
    expect(bookingIdFromReplyAddress(a.replace("cmxt9ga0w", "cmxt9ga0x"))).toBeNull();
    expect(bookingIdFromReplyAddress("r-cmxt9ga0w0000ww7dv0lwwyq6.0000000000000000@reply.bookmein.now")).toBeNull();
    expect(bookingIdFromReplyAddress(a.replace("reply.bookmein.now", "evil.example"))).toBeNull();
    expect(bookingIdFromReplyAddress("hello@reply.bookmein.now")).toBeNull();
  });

  it("is switched off without a secret", () => {
    delete process.env.REPLY_ADDRESS_SECRET;
    expect(replyAddressFor("cmxt9ga0w0000ww7dv0lwwyq6")).toBeNull();
    expect(bookingIdFromReplyAddress("r-cmxt9ga0w0000ww7dv0lwwyq6.0000000000000000@reply.bookmein.now")).toBeNull();
  });
});
