import { describe, expect, it } from "vitest";
import { csvCell } from "@/lib/csv";
import { sniffImageType } from "@/lib/images/sniff";
import { passwordProblem } from "@/lib/auth/password-rules";
import { friendlyPassword } from "@/lib/auth/friendly-password";

describe("spreadsheet exports (audit H6)", () => {
  it("stops guest text running as a formula", () => {
    expect(csvCell('=HYPERLINK("evil","click")')).toBe(`"'=HYPERLINK(""evil"",""click"")"`);
    expect(csvCell("+44 7700")).toBe("'+44 7700");
    expect(csvCell("@sum")).toBe("'@sum");
  });
  it("leaves numbers and ordinary text alone", () => {
    expect(csvCell("-12.50")).toBe("-12.50");
    expect(csvCell("Smith, Jo")).toBe('"Smith, Jo"');
    expect(csvCell(null)).toBe("");
  });
});

describe("logo uploads (audit H5)", () => {
  it("reads the real type from the bytes", () => {
    expect(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImageType(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>'))).toBeNull();
  });
});

describe("passwords (audit S5)", () => {
  it("asks for length, not symbols", () => {
    expect(passwordProblem("short", "a@b.com")).not.toBeNull();
    expect(passwordProblem("password123", "a@b.com")).not.toBeNull();
    expect(passwordProblem("sophie-rumba-2026", "sophie@x.com")).not.toBeNull();
    expect(passwordProblem("maple river candle", "a@b.com")).toBeNull();
  });
  it("generates passwords that pass and are easy to type", () => {
    const p = friendlyPassword();
    expect(p).toMatch(/^[a-z]+-[a-z]+-[a-z]+-[a-z]+-\d{2}$/);
    expect(passwordProblem(p, "a@b.com")).toBeNull();
  });
});
