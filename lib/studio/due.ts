// Due times in a template are offsets from the start of the plan, stored in
// minutes together with the unit the author typed, so "3 days" reads as typed.

export const DUE_UNITS = ["minutes", "hours", "days"] as const;
export type DueUnit = (typeof DUE_UNITS)[number];

const MINUTES_PER: Record<DueUnit, number> = { minutes: 1, hours: 60, days: 1440 };

export function toOffsetMinutes(value: number, unit: DueUnit) {
  return value * MINUTES_PER[unit];
}

/** The number the author typed, for the form's number field. */
export function dueValue(offsetMinutes: number, unit: DueUnit | null) {
  return offsetMinutes / MINUTES_PER[unit ?? "minutes"];
}

export function formatMinutes(minutes: number, unit: DueUnit = "minutes") {
  const value = minutes / MINUTES_PER[unit];
  const label = value === 1 ? unit.slice(0, -1) : unit;
  return `${Number.isInteger(value) ? value : value.toFixed(1)} ${label}`;
}

/** "2 hours", "3 days", or "At the start" for zero. */
export function formatDue(offsetMinutes: number | null, unit: DueUnit | null) {
  if (offsetMinutes === null) return null;
  if (offsetMinutes === 0) return "At the start";
  return formatMinutes(offsetMinutes, unit ?? "minutes");
}
