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

const dateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
  timeZoneName: "short",
});

export function formatDateTime(iso: string): string {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return iso;
  return dateTimeFormatter.format(new Date(parsed));
}
