"use client";

import { useState } from "react";
import { TimeBox } from "@/components/time-box";

/**
 * The weekly opening-hours grid, matching DMN: each day is Open / Closed /
 * Private hire only as three radio columns (all options visible at once,
 * not hidden in a dropdown), plus a "Set all" row that applies one choice
 * to every day. Controlled so "Set all" and the per-day radios stay in
 * sync, but it submits the exact same field names the saveWeeklyHours
 * action already reads: state-${day}, and opensAt-${day}-hour/-minute /
 * closesAt-${day}-hour/-minute (the Safari-safe split, see TimeFieldSelect).
 */

type State = "open" | "closed" | "private_hire_only";


export interface WeeklyDay {
  day: number;
  label: string;
  state: State;
  opensAt: string; // "HH:mm"
  closesAt: string; // "HH:mm"
}

interface Row {
  state: State;
  opensHour: string;
  opensMinute: string;
  closesHour: string;
  closesMinute: string;
}

function toRow(d: WeeklyDay): Row {
  const [oh, om] = d.opensAt.split(":");
  const [ch, cm] = d.closesAt.split(":");
  return { state: d.state, opensHour: oh ?? "18", opensMinute: om ?? "00", closesHour: ch ?? "23", closesMinute: cm ?? "00" };
}

function TimeSelects({
  name,
  hour,
  minute,
  onTime,
  label,
}: {
  name: string;
  hour: string;
  minute: string;
  onTime: (hour: string, minute: string) => void;
  label: string;
}) {
  // One tidy time box (see TimeBox); still submits the hour and minute
  // separately, as saveWeeklyHours reads them.
  return (
    <>
      <TimeBox
        value={`${hour}:${minute}`}
        onChange={(v) => {
          const [h, m] = v.split(":");
          if (h && m) onTime(h, m);
        }}
        label={label}
      />
      <input type="hidden" name={`${name}-hour`} value={hour} />
      <input type="hidden" name={`${name}-minute`} value={minute} />
    </>
  );
}

const STATES: { value: State; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
  { value: "private_hire_only", label: "Private hire only" },
];

export function WeeklyHoursTable({ days, privateHire = true }: { days: WeeklyDay[]; privateHire?: boolean }) {
  const [rows, setRows] = useState<Row[]>(() => days.map(toRow));
  // "Private hire only" is for hospitality, but stays if a day already uses it.
  const states = privateHire || rows.some((r) => r.state === "private_hire_only") ? STATES : STATES.filter((s) => s.value !== "private_hire_only");

  function patch(index: number, change: Partial<Row>) {
    setRows((cur) => cur.map((r, i) => (i === index ? { ...r, ...change } : r)));
  }

  function setAll(change: Partial<Row>) {
    setRows((cur) => cur.map((r) => ({ ...r, ...change })));
  }

  const allState: State | null = rows.every((r) => r.state === rows[0]?.state) ? (rows[0]?.state ?? null) : null;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[620px] text-left text-sm">
        <thead className="border-b border-zinc-100 text-xs uppercase tracking-wide text-zinc-500">
          <tr>
            <th className="px-4 py-2.5">Day</th>
            <th className="px-3 py-2.5 text-center">Open</th>
            <th className="px-3 py-2.5 text-center">Closed</th>
            {states.length === 3 && <th className="px-3 py-2.5 text-center">Private hire only</th>}
            <th className="px-4 py-2.5">Opens</th>
            <th className="px-4 py-2.5">Closes</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-zinc-100 bg-zinc-50/60">
            <td className="px-4 py-3 font-medium text-zinc-500">Set all</td>
            {states.map((s) => (
              <td key={s.value} className="px-3 py-3 text-center">
                <input
                  type="radio"
                  name="setall-state"
                  checked={allState === s.value}
                  onChange={() => setAll({ state: s.value })}
                  className="h-4 w-4"
                  aria-label={`Set all days to ${s.label}`}
                />
              </td>
            ))}
            <td className="px-4 py-3">
              <TimeSelects
                name="setall-opensAt"
                hour={rows[0]?.opensHour ?? "18"}
                minute={rows[0]?.opensMinute ?? "00"}
                onTime={(h, m) => setAll({ opensHour: h, opensMinute: m })}
                label="Every day opens"
              />
            </td>
            <td className="px-4 py-3">
              <TimeSelects
                name="setall-closesAt"
                hour={rows[0]?.closesHour ?? "23"}
                minute={rows[0]?.closesMinute ?? "00"}
                onTime={(h, m) => setAll({ closesHour: h, closesMinute: m })}
                label="Every day closes"
              />
            </td>
          </tr>

          {days.map((d, i) => {
            const row = rows[i];
            return (
              <tr key={d.day} className="border-b border-zinc-50 transition-colors last:border-0 hover:bg-[var(--accent-soft)]/40">
                <td className="px-4 py-3 font-medium text-zinc-900">{d.label}</td>
                {states.map((s) => (
                  <td key={s.value} className="px-3 py-3 text-center">
                    <input
                      type="radio"
                      name={`state-${d.day}`}
                      value={s.value}
                      checked={row.state === s.value}
                      onChange={() => patch(i, { state: s.value })}
                      className="h-4 w-4"
                      aria-label={`${d.label}: ${s.label}`}
                    />
                  </td>
                ))}
                <td className={`px-4 py-3 ${row.state === "closed" ? "invisible" : ""}`}>
                  <TimeSelects
                    name={`opensAt-${d.day}`}
                    hour={row.opensHour}
                    minute={row.opensMinute}
                    onTime={(h, m) => patch(i, { opensHour: h, opensMinute: m })}
                    label={`${d.label} opens`}
                  />
                </td>
                <td className={`px-4 py-3 ${row.state === "closed" ? "invisible" : ""}`}>
                  <span className="inline-flex items-center gap-2">
                    <TimeSelects
                      name={`closesAt-${d.day}`}
                      hour={row.closesHour}
                      minute={row.closesMinute}
                      onTime={(h, m) => patch(i, { closesHour: h, closesMinute: m })}
                      label={`${d.label} closes`}
                    />
                    {`${row.closesHour}:${row.closesMinute}` <= `${row.opensHour}:${row.opensMinute}` && (
                      <span className="text-xs font-medium text-zinc-500">next day</span>
                    )}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
