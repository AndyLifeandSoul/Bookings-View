import { beforeAll, describe, expect, it } from "vitest";
import { allowedWhileViewing, readViewAs, viewAsCookieValue } from "../hq/view-as";

beforeAll(() => {
  process.env.AUTH_SECRET = "x".repeat(40);
});

describe("view as venue", () => {
  it("reads back a cookie it made, for the same login", () => {
    const v = viewAsCookieValue("user1", "co_a", 1000);
    expect(readViewAs(v, "user1", 1001)).toBe("co_a");
  });
  it("refuses another login, an expired or a tampered cookie", () => {
    const v = viewAsCookieValue("user1", "co_a", 1000);
    expect(readViewAs(v, "user2", 1001)).toBeNull();
    expect(readViewAs(v, "user1", 1000 + 3601)).toBeNull();
    expect(readViewAs(v.replace("co_a", "co_b"), "user1", 1001)).toBeNull();
    expect(readViewAs("junk", "user1", 1001)).toBeNull();
  });
  it("only lets reads, sign out and HQ through", () => {
    expect(allowedWhileViewing("GET", "/admin/settings")).toBe(true);
    expect(allowedWhileViewing("POST", "/admin/dv8/details")).toBe(false);
    expect(allowedWhileViewing("POST", "/hq/view")).toBe(true);
    expect(allowedWhileViewing("POST", "/api/auth/logout")).toBe(true);
  });
});
