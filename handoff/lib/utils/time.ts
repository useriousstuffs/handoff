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
