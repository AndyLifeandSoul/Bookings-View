import { describe, expect, it } from "vitest";
import { compareGuest, guestUpdate, phoneKey, pickGuest, type GuestDetails } from "../match";

const sophie: GuestDetails = { name: "Sophie Brindley", email: "sophie@example.com", phone: "07700 900123", birthday: "1995-04-12" };

describe("phoneKey", () => {
  it("treats +44, 0044 and (0) the same as a leading 0", () => {
    expect(phoneKey("07700 900123")).toBe("07700900123");
    expect(phoneKey("+44 7700 900123")).toBe("07700900123");
    expect(phoneKey("0044 7700 900123")).toBe("07700900123");
    expect(phoneKey("+44 (0)7700-900 123")).toBe("07700900123");
  });
  it("ignores junk", () => {
    expect(phoneKey("No Phone Number")).toBeNull();
    expect(phoneKey("123")).toBeNull();
    expect(phoneKey(null)).toBeNull();
  });
});

describe("compareGuest: Andy's 3 of 4 rule", () => {
  it("name, email and birthday match, phone different: same guest, phone updated", () => {
    const booking = { ...sophie, phone: "07123 456789" };
    const r = compareGuest(sophie, booking);
    expect(r.same).toBe(true);
    expect(r.differs).toEqual(["phone"]);
    expect(guestUpdate(sophie, booking, r, true)).toEqual({ phone: "07123 456789" });
  });

  it("name, email and phone match, birthday different: same guest, birthday updated", () => {
    const booking = { ...sophie, birthday: "1995-04-21" };
    const r = compareGuest(sophie, booking);
    expect(r.same).toBe(true);
    expect(guestUpdate(sophie, booking, r, true)).toEqual({ birthday: "1995-04-21" });
  });

  it("new surname, everything else the same: name updated", () => {
    const booking = { ...sophie, name: "Sophie Smith" };
    const r = compareGuest(sophie, booking);
    expect(r.same).toBe(true);
    expect(guestUpdate(sophie, booking, r, true)).toEqual({ name: "Sophie Smith" });
  });

  it("only 2 of 4 match: a different guest", () => {
    const booking = { ...sophie, phone: "07123 456789", birthday: "1990-01-01" };
    expect(compareGuest(sophie, booking).same).toBe(false);
  });

  it("ignores case and spacing", () => {
    const booking = { name: "  sophie   BRINDLEY", email: "Sophie@Example.com ", phone: "+447700900123", birthday: "1995-04-12" };
    const r = compareGuest(sophie, booking);
    expect(r.same).toBe(true);
    expect(r.differs).toEqual([]);
    expect(guestUpdate(sophie, booking, r, true)).toEqual({});
  });
});

describe("compareGuest: no birthday to compare, 2 of 3", () => {
  const noBday = { ...sophie, birthday: null };

  it("name and email match, phone different: same guest, phone updated", () => {
    const booking = { ...noBday, phone: "07123 456789" };
    const r = compareGuest(noBday, booking);
    expect(r.same).toBe(true);
    expect(guestUpdate(noBday, booking, r, true)).toEqual({ phone: "07123 456789" });
  });

  it("name and phone match, email different: same guest, email updated", () => {
    const booking = { ...noBday, email: "sophie.b@work.example" };
    const r = compareGuest(noBday, booking);
    expect(r.same).toBe(true);
    expect(guestUpdate(noBday, booking, r, true)).toEqual({ email: "sophie.b@work.example" });
  });

  it("email and phone match, name different: same guest, name updated", () => {
    const booking = { ...noBday, name: "Soph B" };
    const r = compareGuest(noBday, booking);
    expect(r.same).toBe(true);
    expect(guestUpdate(noBday, booking, r, true)).toEqual({ name: "Soph B" });
  });

  it("adds the birthday when the record has none and they gave one this time (Andy's addition)", () => {
    const booking = { ...sophie, phone: "07123 456789" };
    const r = compareGuest(noBday, booking);
    expect(r.same).toBe(true);
    expect(guestUpdate(noBday, booking, r, true)).toEqual({ phone: "07123 456789", birthday: "1995-04-12" });
  });

  it("name alone is never enough", () => {
    const booking = { ...noBday, email: "someone@else.example", phone: "07000 000000" };
    expect(compareGuest(noBday, booking).same).toBe(false);
  });

  it("a partner booking from the same inbox is a different guest", () => {
    const booking = { name: "Tom Brindley", email: "sophie@example.com", phone: "07999 111222", birthday: null };
    expect(compareGuest(noBday, booking).same).toBe(false);
  });
});

describe("never wipes, and old bookings don't roll details back", () => {
  it("a booking with no phone keeps the saved phone", () => {
    const booking = { ...sophie, phone: null };
    const r = compareGuest(sophie, booking);
    expect(r.same).toBe(true);
    expect(guestUpdate(sophie, booking, r, true)).toEqual({});
  });

  it("an older booking linked late only fills blanks", () => {
    const record = { ...sophie, birthday: null };
    const older = { ...sophie, phone: "07123 456789" };
    const r = compareGuest(record, older);
    expect(r.same).toBe(true);
    expect(guestUpdate(record, older, r, false)).toEqual({ birthday: "1995-04-12" });
  });
});

describe("pickGuest", () => {
  it("prefers the record with most fields matching, then the latest visit", () => {
    const a = { ...sophie, birthday: null, lastBookingDate: new Date("2026-12-01") };
    const b = { ...sophie, lastBookingDate: new Date("2026-01-01") };
    const c = { ...sophie, lastBookingDate: new Date("2026-06-01") };
    expect(pickGuest([a, b], sophie)?.record).toBe(b);
    expect(pickGuest([b, c], sophie)?.record).toBe(c);
    expect(pickGuest([{ ...a, name: "Someone Else", phone: null }], sophie)).toBeNull();
  });
});
