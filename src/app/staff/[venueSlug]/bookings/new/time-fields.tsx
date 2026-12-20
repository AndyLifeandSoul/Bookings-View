import { TimeSelect } from "@/components/time-select";
import type { PartyDurationRule } from "@/lib/availability/party-duration";

export interface BookingTypeOption {
  id: string;
  name: string;
  minDurationMinutes: number;
  /// Longer minimum stays for bigger groups (see party-duration.ts). Staff
  /// can still pick any length; this only sets the starting end time.
  partyDurationRules?: PartyDurationRule[];
  /// Set for a type that counts places per session instead of using tables
  /// (capacityMode TICKETED): how many places each session has.
  ticketCapacity?: number | null;
  /// The set start time, for a type that always starts at the same time
  /// (a course at 09:00), so the form starts there.
  setStart?: string | null;
}

/**
 * Booking type, start time and end time for the "Add booking" form.
 * Controlled from the parent (new-booking-form.tsx), which also needs these
 * values for the live table lookup. End time follows the booking type's
 * shortest stay whenever the type or start time changes; a manual change to
 * it sticks until then. Times are dropdowns (TimeSelect), not the native
 * time input, which Safari leaves half-filled and then rejects.
 */
export function TimeFields({
  bookingTypes,
  bookingTypeId,
  onBookingTypeChange,
  startTime,
  onStartTimeChange,
  endTime,
  onEndTimeChange,
}: {
  bookingTypes: BookingTypeOption[];
  bookingTypeId: string;
  onBookingTypeChange: (id: string) => void;
  startTime: string;
  onStartTimeChange: (value: string) => void;
  endTime: string;
  onEndTimeChange: (value: string) => void;
}) {
  return (
    <>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-zinc-700">Booking type</span>
        <select
          required
          value={bookingTypeId}
          onChange={(e) => onBookingTypeChange(e.target.value)}
          className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
        >
          {bookingTypes.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium text-zinc-700">Arrives</span>
        <TimeSelect night value={startTime} onChange={onStartTimeChange} label="Arrival time" />
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium text-zinc-700">Leaves</span>
        <TimeSelect night value={endTime} onChange={onEndTimeChange} label="Leaving time" />
      </div>
    </>
  );
}

export function computeEndTime(startTime: string, durationMinutes: number | undefined): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(startTime);
  if (!match || durationMinutes == null) return startTime;
  const startMinutes = Number(match[1]) * 60 + Number(match[2]);
  // Kept past midnight (25:00), the way bookings are stored (audit D2).
  const endMinutes = startMinutes + durationMinutes;
  const h = Math.floor(endMinutes / 60);
  const m = endMinutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
