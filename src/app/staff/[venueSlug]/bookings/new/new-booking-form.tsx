"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createManualBooking, getSessionPlaces, getTableAvailability, searchGuests, type GuestMatch } from "./actions";
import { computeEndTime, type BookingTypeOption } from "./time-fields";
import { minDurationForParty } from "@/lib/availability/party-duration";
import { Armchair, CalendarDays, ClipboardCheck, Mail, Minus, Phone, Plus, UserRound } from "lucide-react";
import { Button, buttonStyles } from "@/components/ui/button";
import { DatePicker } from "@/components/date-picker";
import { TimeSlotSelect } from "@/components/time-slot-select";
import { shortDateLabel } from "@/components/ui/calendar";
import { OCCASIONS } from "@/lib/bookings/occasions";
import { GuestTagBadges } from "@/components/guest-tag-badges";

export interface TableOption {
  id: string;
  label: string;
  minCovers: number;
  maxCovers: number;
  areaId: string | null;
}

/**
 * The "Add booking" form for phoned-in and in-person bookings.
 *
 * Every field is React state, so a failed save shows the error and keeps
 * everything typed. The action is called directly rather than through the
 * form's action prop for the same reason.
 *
 * As the date, times, type and party size change, the table list below is
 * refreshed (debounced) from getTableAvailability: booked tables are greyed
 * out, the best fit is marked, and a picked table that becomes booked is
 * dropped with a notice. Tables are grouped by area.
 *
 * Typing a name, email or phone looks up past guests, so a regular's
 * details, tags and allergies can be filled in with one tap.
 */

/** Matches the server's cap in searchGuests (actions.ts). */
const GUEST_LIMIT = 8;

/** The same rules as the server search, for narrowing results already here. */
function guestMatches(g: GuestMatch, query: string): boolean {
  const digits = query.replace(/\D/g, "");
  if (digits.length >= 4 && /^[+\d\s()-]+$/.test(query)) return (g.phone ?? "").replace(/\D/g, "").includes(digits);
  const name = g.name.toLowerCase();
  return name.startsWith(query) || name.includes(` ${query}`) || (query.length >= 3 && (g.email ?? "").toLowerCase().startsWith(query));
}

export function NewBookingForm({
  venueId,
  venueSlug,
  defaultDate,
  bookingTypes,
  tables,
  areas,
  staffName,
  hospitality = true,
}: {
  venueId: string;
  venueSlug: string;
  defaultDate: string;
  bookingTypes: BookingTypeOption[];
  tables: TableOption[];
  areas: { id: string; name: string }[];
  staffName: string;
  /** False for courses and visits: no occasion or dietary needs, and places rather than guests. */
  hospitality?: boolean;
}) {
  const [date, setDate] = useState(defaultDate);
  const [bookingTypeId, setBookingTypeId] = useState(bookingTypes[0]?.id ?? "");
  const firstStart = bookingTypes[0]?.setStart ?? "18:00";
  const [startTime, setStartTime] = useState(firstStart);
  const [endTime, setEndTime] = useState(() => computeEndTime(firstStart, bookingTypes[0]?.minDurationMinutes));
  const [partySize, setPartySize] = useState("2");
  const [takenByStaffName, setTakenByStaffName] = useState(staffName);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [occasion, setOccasion] = useState("");
  const [dietaryNotes, setDietaryNotes] = useState("");
  const [notes, setNotes] = useState("");
  const [staffNotes, setStaffNotes] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [tableIds, setTableIds] = useState<Set<string>>(new Set());

  const [unavailableTableIds, setUnavailableTableIds] = useState<Set<string>>(new Set());
  const [recommendedTableIds, setRecommendedTableIds] = useState<string[]>([]);
  const [removedNotice, setRemovedNotice] = useState<string | null>(null);

  const [matches, setMatches] = useState<GuestMatch[]>([]);
  const [pickedGuest, setPickedGuest] = useState<GuestMatch | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const requestId = useRef(0);
  const searchId = useRef(0);

  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const isToday = date === today;
  const hasEmail = customerEmail.includes("@");

  /** The type's shortest stay for this many guests (bigger groups can need longer). */
  function shortestStay(typeId: string, guests: string): number | undefined {
    const type = bookingTypes.find((t) => t.id === typeId);
    if (!type) return undefined;
    return minDurationForParty(type.minDurationMinutes, type.partyDurationRules, Number(guests) || 0);
  }

  function handleBookingTypeChange(id: string) {
    setBookingTypeId(id);
    // A course that always starts at 09:00 moves the time there.
    const start = bookingTypes.find((t) => t.id === id)?.setStart ?? startTime;
    setStartTime(start);
    setEndTime(computeEndTime(start, shortestStay(id, partySize)));
  }

  function handleStartTimeChange(value: string) {
    setStartTime(value);
    setEndTime(computeEndTime(value, shortestStay(bookingTypeId, partySize)));
  }

  /**
   * A bigger group can push the end time later (e.g. 6+ stay at least 2
   * hours), but never pulls it earlier: a longer stay staff already chose
   * is kept, and they can still shorten it by hand afterwards.
   */
  function handlePartySizeChange(value: string) {
    setPartySize(value);
    const min = shortestStay(bookingTypeId, value);
    const longEnough = computeEndTime(startTime, min);
    if (min != null && endTime < longEnough) setEndTime(longEnough);
  }

  function toggleTable(id: string) {
    setTableIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // A type that counts places per session has no tables: show how many
  // places that session has left instead.
  const capacity = bookingTypes.find((t) => t.id === bookingTypeId)?.ticketCapacity ?? null;
  const ticketed = capacity != null;
  const [placesBooked, setPlacesBooked] = useState<number | null>(null);
  useEffect(() => {
    if (!ticketed || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{1,2}:\d{2}$/.test(startTime) || !bookingTypeId) return;
    let live = true;
    const timer = setTimeout(() => {
      getSessionPlaces({ venueId, date, startTime, bookingTypeId }).then((r) => live && setPlacesBooked(r.booked));
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [ticketed, venueId, date, startTime, bookingTypeId]);

  // Live table availability, debounced; requestId drops stale responses.
  useEffect(() => {
    const partySizeNum = Number(partySize);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !/^\d{1,2}:\d{2}$/.test(startTime) ||
      !/^\d{1,2}:\d{2}$/.test(endTime) ||
      !bookingTypeId ||
      !Number.isInteger(partySizeNum) ||
      partySizeNum < 1 ||
      tables.length === 0 ||
      ticketed
    ) {
      return;
    }
    const thisRequest = ++requestId.current;
    const timer = setTimeout(() => {
      getTableAvailability({ venueId, date, startTime, endTime, bookingTypeId, partySize: partySizeNum }).then((result) => {
        if (thisRequest !== requestId.current) return;
        setUnavailableTableIds(new Set(result.unavailableTableIds));
        setRecommendedTableIds(result.recommendedTableIds);
        setTableIds((prev) => {
          const nowBooked = [...prev].filter((id) => result.unavailableTableIds.includes(id));
          if (nowBooked.length === 0) return prev;
          const labels = nowBooked
            .map((id) => tables.find((t) => t.id === id)?.label)
            .filter(Boolean)
            .join(", ");
          setRemovedNotice(`${labels} ${nowBooked.length === 1 ? "is" : "are"} booked at this time, so we took ${nowBooked.length === 1 ? "it" : "them"} off.`);
          const next = new Set(prev);
          for (const id of nowBooked) next.delete(id);
          return next;
        });
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [venueId, date, startTime, endTime, bookingTypeId, partySize, tables, ticketed]);

  // Live guest search on whichever contact field was typed in last, across
  // every venue. Light on the server: it waits for a 150ms pause in typing,
  // remembers every answer, and when a shorter search already returned the
  // whole list (fewer than 8), a longer one ("An" then "And") is narrowed
  // here in the browser without asking the server at all.
  const searchCache = useRef(new Map<string, GuestMatch[]>());
  const [activeMatch, setActiveMatch] = useState(-1);
  function showMatches(found: GuestMatch[]) {
    setMatches(found);
    setActiveMatch(found.length ? 0 : -1);
  }
  function lookup(q: string) {
    const query = q.trim().toLowerCase();
    const thisSearch = ++searchId.current;
    if (query.length < 2) {
      showMatches([]);
      return;
    }
    const cached = searchCache.current.get(query);
    if (cached) {
      showMatches(cached);
      return;
    }
    for (let n = query.length - 1; n >= 2; n--) {
      const shorter = searchCache.current.get(query.slice(0, n));
      if (shorter && shorter.length < GUEST_LIMIT) {
        const narrowed = shorter.filter((g) => guestMatches(g, query));
        searchCache.current.set(query, narrowed);
        showMatches(narrowed);
        return;
      }
    }
    setTimeout(() => {
      if (thisSearch !== searchId.current) return;
      searchGuests(venueId, query).then((found) => {
        searchCache.current.set(query, found);
        if (thisSearch === searchId.current) showMatches(found);
      });
    }, 150);
  }
  function onSearchKeys(e: React.KeyboardEvent<HTMLInputElement>) {
    if (matches.length === 0) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActiveMatch((i) => (i + step + matches.length) % matches.length);
    } else if (e.key === "Enter" && activeMatch >= 0) {
      e.preventDefault();
      pickGuest(matches[activeMatch]);
    } else if (e.key === "Escape") {
      searchId.current++;
      showMatches([]);
    }
  }

  function pickGuest(g: GuestMatch) {
    searchId.current++;
    setPickedGuest(g);
    showMatches([]);
    setCustomerName(g.name);
    setCustomerEmail(g.email ?? "");
    setCustomerPhone(g.phone ?? "");
    if (g.allergies && !dietaryNotes) setDietaryNotes(g.allergies);
  }

  const tablesByArea = useMemo(() => {
    const groups = new Map<string, TableOption[]>();
    for (const t of tables) {
      const key = t.areaId ?? "";
      groups.set(key, [...(groups.get(key) ?? []), t]);
    }
    const ordered = areas.filter((a) => groups.has(a.id)).map((a) => ({ name: a.name, tables: groups.get(a.id)! }));
    if (groups.has("")) ordered.push({ name: areas.length > 0 ? "No area" : "Tables", tables: groups.get("")! });
    return ordered;
  }, [tables, areas]);

  const pickedSeats = [...tableIds].reduce((sum, id) => sum + (tables.find((t) => t.id === id)?.maxCovers ?? 0), 0);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const fd = new FormData();
    fd.set("venueId", venueId);
    fd.set("venueSlug", venueSlug);
    fd.set("date", date);
    fd.set("startTime", startTime);
    fd.set("endTime", endTime);
    fd.set("bookingTypeId", bookingTypeId);
    fd.set("partySize", partySize);
    fd.set("takenByStaffName", takenByStaffName);
    fd.set("customerName", customerName);
    fd.set("customerEmail", customerEmail);
    fd.set("customerPhone", customerPhone);
    fd.set("occasion", occasion);
    fd.set("dietaryNotes", dietaryNotes);
    fd.set("notes", notes);
    fd.set("staffNotes", staffNotes);
    fd.set("sendEmail", sendEmail && hasEmail ? "on" : "off");
    for (const id of tableIds) fd.append("tableIds", id);
    startTransition(async () => {
      const result = await createManualBooking(fd);
      // Success redirects inside the action, so only an error comes back.
      if (result?.error) {
        setError(result.error);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  }

  const type = bookingTypes.find((t) => t.id === bookingTypeId);
  const stayMinutes = toMins(endTime) - toMins(startTime);
  const stayLabel = stayMinutes > 0 ? `${Math.floor(stayMinutes / 60) ? `${Math.floor(stayMinutes / 60)}h` : ""}${stayMinutes % 60 ? ` ${stayMinutes % 60}m` : ""}`.trim() : "";
  const guests = Number(partySize) || 0;
  const pickedLabels = [...tableIds].map((id) => tables.find((t) => t.id === id)?.label).filter(Boolean).join(" + ");

  return (
    <form onSubmit={submit} className="flex flex-col">
      {error && (
        <p role="alert" className="animate-in mb-4 rounded-xl border border-red-100 bg-[var(--danger-soft)] px-4 py-2.5 text-sm text-[var(--danger-soft-text)]">
          {error}
        </p>
      )}

      <Section icon={CalendarDays} title="When">
        <div className="flex flex-col gap-1.5">
          <FieldLabel>Booking type</FieldLabel>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Booking type">
            {bookingTypes.map((t) => {
              const on = t.id === bookingTypeId;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => handleBookingTypeChange(t.id)}
                  className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                    on
                      ? "border-[var(--accent)] bg-[var(--accent)] text-white shadow-sm"
                      : "border-zinc-300 bg-white text-zinc-700 hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  }`}
                >
                  {t.name}
                </button>
              );
            })}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-[auto_1fr_1fr]">
          <div className="flex flex-col gap-1.5">
            <FieldLabel>Date</FieldLabel>
            <DatePicker value={date} onChange={(v) => v && setDate(v)} label="Booking date" />
          </div>
          <div className="flex flex-col gap-1.5">
            <FieldLabel>Arrives</FieldLabel>
            <TimeSlotSelect value={startTime} onChange={handleStartTimeChange} label="Arrival time" />
          </div>
          <div className="flex flex-col gap-1.5">
            <FieldLabel>Leaves</FieldLabel>
            <TimeSlotSelect value={endTime} onChange={setEndTime} label="Leaving time" hint={stayLabel} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <FieldLabel>{hospitality ? "Guests" : "Places"}</FieldLabel>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex h-10 items-center overflow-hidden rounded-lg border border-zinc-300 bg-white shadow-sm">
              <button type="button" onClick={() => handlePartySizeChange(String(Math.max(1, guests - 1)))} aria-label="One fewer guest" className="flex h-full w-10 items-center justify-center text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900">
                <Minus className="h-4 w-4" strokeWidth={2.25} />
              </button>
              <input
                type="number"
                min={1}
                required
                inputMode="numeric"
                aria-label="Guests"
                value={partySize}
                onChange={(e) => handlePartySizeChange(e.target.value)}
                className="h-full w-14 border-x border-zinc-200 text-center text-sm font-semibold tabular-nums text-zinc-900 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
              />
              <button type="button" onClick={() => handlePartySizeChange(String(guests + 1))} aria-label="One more guest" className="flex h-full w-10 items-center justify-center text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900">
                <Plus className="h-4 w-4" strokeWidth={2.25} />
              </button>
            </div>
            {[2, 4, 6, 8, 10].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => handlePartySizeChange(String(n))}
                className={`h-8 min-w-8 rounded-full px-2.5 text-xs font-semibold tabular-nums transition-colors ${
                  guests === n ? "bg-[var(--accent-soft)] text-[var(--accent-soft-text)]" : "text-zinc-500 hover:bg-zinc-100"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      </Section>

      <Section icon={UserRound} title={hospitality ? "Guest" : "Customer"}>
        <div className="flex flex-col gap-1.5">
          <FieldLabel>Name</FieldLabel>
          <input
            type="text"
            required
            autoComplete="off"
            value={customerName}
            onChange={(e) => {
              setCustomerName(e.target.value);
              setPickedGuest(null);
              lookup(e.target.value);
            }}
            onKeyDown={onSearchKeys}
            role="combobox"
            aria-expanded={matches.length > 0}
            aria-controls="guest-matches"
            aria-autocomplete="list"
            placeholder={hospitality ? "Who's the booking for? Start typing to find a guest" : "Who's the booking for? Start typing to find them"}
            className={field}
          />
          {matches.length > 0 && (
            <div id="guest-matches" role="listbox" className="rounded-xl border border-zinc-200 bg-white p-1 shadow-sm">
              <p className="px-2.5 pt-1.5 text-xs font-semibold text-zinc-500">Been in before?</p>
              {matches.map((g, i) => (
                <button
                  key={g.key}
                  type="button"
                  role="option"
                  aria-selected={i === activeMatch}
                  onMouseEnter={() => setActiveMatch(i)}
                  onClick={() => pickGuest(g)}
                  className={`flex w-full flex-col items-start rounded-lg px-2.5 py-2 text-left ${i === activeMatch ? "bg-[var(--accent-soft)]/70" : "hover:bg-[var(--accent-soft)]/60"}`}
                >
                  <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-zinc-900">
                    {g.name}
                    <GuestTagBadges tags={g.tags} size="xs" />
                  </span>
                  <span className="text-xs text-zinc-500">
                    {[g.phone, g.email, `${g.visits} ${g.visits === 1 ? "visit" : "visits"}`, g.venues.slice(0, 3).join(", ")].filter(Boolean).join(" · ")}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <FieldLabel>Phone</FieldLabel>
            <IconInput icon={Phone}>
              <input
                type="tel"
                autoComplete="off"
                value={customerPhone}
                onChange={(e) => {
                  setCustomerPhone(e.target.value);
                  setPickedGuest(null);
                  lookup(e.target.value);
                }}
                className={`${field} pl-9`}
              />
            </IconInput>
          </div>
          <div className="flex flex-col gap-1.5">
            <FieldLabel>Email</FieldLabel>
            <IconInput icon={Mail}>
              <input
                type="email"
                autoComplete="off"
                value={customerEmail}
                onChange={(e) => {
                  setCustomerEmail(e.target.value);
                  setPickedGuest(null);
                  lookup(e.target.value);
                }}
                className={`${field} pl-9`}
              />
            </IconInput>
          </div>
        </div>
        {!isToday && !customerPhone.trim() && !hasEmail && (
          <p className="-mt-1 text-xs text-zinc-500">A future booking needs a phone number or email.</p>
        )}

        {pickedGuest && pickedGuest.tags.length > 0 && (
          <div className="-mt-1 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-zinc-500">Guest tags:</span>
            <GuestTagBadges tags={pickedGuest.tags} size="xs" />
          </div>
        )}
        {pickedGuest && (pickedGuest.allergies || pickedGuest.staffNotes || pickedGuest.noShows > 0) && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            {pickedGuest.allergies && <p>Allergies on file: {pickedGuest.allergies}</p>}
            {pickedGuest.staffNotes && <p>Note: {pickedGuest.staffNotes}</p>}
            {pickedGuest.noShows > 0 && (
              <p>
                {pickedGuest.noShows} no-show{pickedGuest.noShows === 1 ? "" : "s"} before.
              </p>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2" hidden={!hospitality}>
          <div className="flex flex-col gap-1.5">
            <FieldLabel>Occasion</FieldLabel>
            <select value={occasion} onChange={(e) => setOccasion(e.target.value)} className={field}>
              <option value="">None</option>
              {OCCASIONS.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <FieldLabel>Allergies or dietary needs</FieldLabel>
            <input type="text" value={dietaryNotes} onChange={(e) => setDietaryNotes(e.target.value)} placeholder="e.g. nut allergy, 2 vegan" className={field} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <FieldLabel>{hospitality ? <>Guest&apos;s requests</> : "Anything we should know"}</FieldLabel>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Anything they asked for" className={area} />
          </div>
          <div className="flex flex-col gap-1.5">
            <FieldLabel>Staff note</FieldLabel>
            <textarea value={staffNotes} onChange={(e) => setStaffNotes(e.target.value)} rows={2} placeholder="Only staff see this" className={area} />
          </div>
        </div>
      </Section>

      {ticketed ? (
        <Section icon={Armchair} title="Places">
          <p className="text-sm text-zinc-600">
            {placesBooked == null
              ? `${capacity} places per session.`
              : `${Math.max(0, capacity - placesBooked)} of ${capacity} places left at ${startTime}${Number(partySize) > capacity - placesBooked ? ", so this booking won't fit." : "."}`}
          </p>
        </Section>
      ) : (
      <Section
        icon={Armchair}
        title="Tables"
        aside={tableIds.size > 0 ? <span className="text-xs font-medium text-zinc-600">{tableIds.size} picked, seats up to {pickedSeats}</span> : null}
      >
        {tables.length === 0 ? (
          <p className="text-sm text-zinc-500">No tables set up yet. Add them in Settings, Tables and areas.</p>
        ) : (
          <>
            {removedNotice && <p className="text-xs text-[var(--danger-soft-text)]">{removedNotice}</p>}
            {recommendedTableIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--success-soft)] px-3.5 py-2.5 text-sm">
                <span className="text-[var(--success-soft-text)]">
                  <span className="font-semibold">Best fit:</span> {recommendedLabel(recommendedTableIds, tables)}
                </span>
                <button type="button" onClick={() => setTableIds(new Set(recommendedTableIds))} className={buttonStyles("secondary", "sm")}>
                  Use this
                </button>
              </div>
            )}
            <div className="flex flex-col gap-3">
              {tablesByArea.map((group) => (
                <div key={group.name} className="flex flex-col gap-1.5">
                  {tablesByArea.length > 1 && <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">{group.name}</span>}
                  <div className="flex flex-wrap gap-1.5">
                    {group.tables.map((table) => {
                      const unavailable = unavailableTableIds.has(table.id);
                      const recommended = recommendedTableIds.includes(table.id);
                      const selected = tableIds.has(table.id);
                      return (
                        <label
                          key={table.id}
                          title={unavailable ? "Booked at this time" : `Seats ${table.minCovers} to ${table.maxCovers}`}
                          className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent)] ${
                            unavailable
                              ? "cursor-not-allowed border-zinc-200 bg-zinc-50 text-zinc-400 line-through"
                              : selected
                                ? "cursor-pointer border-[var(--accent)] bg-[var(--accent)] text-white shadow-sm"
                                : recommended
                                  ? "cursor-pointer border-[var(--success-soft-text)]/40 bg-[var(--success-soft)] text-zinc-900"
                                  : "cursor-pointer border-zinc-300 bg-white text-zinc-800 hover:border-[var(--accent)]"
                          }`}
                        >
                          <input type="checkbox" checked={selected} disabled={unavailable} onChange={() => toggleTable(table.id)} className="sr-only" />
                          <span className="font-medium">{table.label}</span>
                          <span className={`text-xs tabular-nums ${selected ? "text-white/80" : "text-zinc-400"}`}>{table.maxCovers}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Section>
      )}

      <Section icon={ClipboardCheck} title="Finish" last>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <FieldLabel>Taken by</FieldLabel>
            <input type="text" value={takenByStaffName} onChange={(e) => setTakenByStaffName(e.target.value)} placeholder="Your name" className={field} />
          </div>
          <label className={`flex items-center gap-2.5 self-end rounded-lg px-1 pb-2.5 text-sm ${hasEmail ? "text-zinc-800" : "text-zinc-400"}`}>
            <input
              type="checkbox"
              checked={sendEmail && hasEmail}
              disabled={!hasEmail}
              onChange={(e) => setSendEmail(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 accent-[var(--accent)]"
            />
            {hospitality ? "Email the guest a confirmation" : "Email them a confirmation"}
          </label>
        </div>
      </Section>

      {/* Stays at the bottom of the panel: what's about to be booked, and the button. */}
      <div className="sticky bottom-0 z-10 -mx-5 -mb-5 mt-2 flex flex-wrap items-center justify-between gap-3 rounded-b-2xl border-t border-zinc-200 bg-white/95 px-5 py-3.5 backdrop-blur">
        <p className="min-w-0 text-sm text-zinc-600">
          <span className="font-semibold text-zinc-900">{customerName.trim() || "New booking"}</span>
          {" · "}
          {shortDateLabel(date)}, {clockLabel(startTime)} to {clockLabel(endTime)}
          {" · "}
          {guests || "?"} {hospitality ? (guests === 1 ? "guest" : "guests") : guests === 1 ? "place" : "places"}
          {type ? ` · ${type.name}` : ""}
          {pickedLabels ? ` · ${pickedLabels}` : ""}
        </p>
        <Button type="submit" disabled={isPending} className="px-5 py-2.5">
          {isPending ? "Adding..." : "Add booking"}
        </Button>
      </div>
    </form>
  );
}

const field =
  "h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 shadow-sm outline-none transition-colors placeholder:text-zinc-400 hover:border-zinc-400 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15";
const area =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm outline-none transition-colors placeholder:text-zinc-400 hover:border-zinc-400 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15";

function Section({
  icon: Icon,
  title,
  aside,
  last = false,
  children,
}: {
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  title: string;
  aside?: React.ReactNode;
  last?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className={`flex flex-col gap-4 py-5 first:pt-0 ${last ? "" : "border-b border-zinc-100"}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
            <Icon className="h-3.5 w-3.5" strokeWidth={2.25} />
          </span>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <span className="text-[13px] font-medium text-zinc-700">{children}</span>;
}

function IconInput({ icon: Icon, children }: { icon: React.ComponentType<{ className?: string; strokeWidth?: number }>; children: React.ReactNode }) {
  return (
    <span className="relative block">
      <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" strokeWidth={2} />
      {children}
    </span>
  );
}

function toMins(t: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t);
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
}

function clockLabel(t: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t);
  return m ? `${String(Number(m[1]) % 24).padStart(2, "0")}:${m[2]}` : t;
}

function recommendedLabel(ids: string[], tables: TableOption[]): string {
  const picked = ids.map((id) => tables.find((t) => t.id === id)).filter((t): t is TableOption => Boolean(t));
  const seats = picked.reduce((s, t) => s + t.maxCovers, 0);
  return `${picked.map((t) => t.label).join(" + ")} (seats ${seats})`;
}
