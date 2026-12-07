export function nowIso(): string {
  return new Date().toISOString();
}

export function isoAfterSeconds(seconds: number): string {
  return new Date(Date.now() + seconds * 1000).toISOString();
}

export function isPast(iso: string): boolean {
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) && parsed <= Date.now();
}

/**
 * Demo meetup window relative to today, so seeded listings never advertise a
 * time that has already passed. `dayOffset` is days from now, `hourUtc` the UTC
 * hour it opens.
 */
export function meetupWindowUtc(
  dayOffset: number,
  hourUtc: number,
  hours = 2,
): { start: string; end: string } {
  const start = new Date();
  start.setUTCDate(start.getUTCDate() + dayOffset);
  start.setUTCHours(hourUtc, 0, 0, 0);
  const end = new Date(start.getTime() + hours * 60 * 60 * 1000);
  return { start: start.toISOString(), end: end.toISOString() };
}
