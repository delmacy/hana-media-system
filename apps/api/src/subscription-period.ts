/** A first, paid subscription term. The end is exclusive. */
export type SubscriptionPeriod = {
  readonly startsAt: string;
  readonly endsAt: string;
};

const UTC_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

function parseConfirmedAt(value: string): Date {
  if (typeof value !== "string" || !UTC_INSTANT.test(value)) {
    throw new TypeError("confirmedAt must be an ISO UTC instant ending in Z");
  }
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 19) !== value.slice(0, 19)) {
    throw new TypeError("confirmedAt must be a valid ISO UTC instant");
  }
  return date;
}

function localParts(instant: Date, timeZone: string): number[] {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return ["year", "month", "day", "hour", "minute", "second"].map((key) => Number(values[key]));
}

function offsetAt(instantMs: number, timeZone: string): number {
  const instant = new Date(instantMs);
  const [year, month, day, hour, minute, second] = localParts(instant, timeZone);
  const localAsUtc = Date.UTC(year!, month! - 1, day!, hour!, minute!, second!);
  return localAsUtc - Math.floor(instantMs / 1000) * 1000;
}

function localDateTimeToUtc(parts: number[], millisecond: number, timeZone: string): Date {
  const [year, month, day, hour, minute, second] = parts;
  const localAsUtc = Date.UTC(year!, month! - 1, day!, hour!, minute!, second!, millisecond);
  let result = localAsUtc;
  // Resolve the explicit local wall time using the zone's offset. Two passes
  // also handle an offset transition at the target boundary.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    result = localAsUtc - offsetAt(result, timeZone);
  }
  return new Date(result);
}

/**
 * Calculates the first paid month from the verified payment confirmation.
 * Calendar arithmetic is done in the supplied IANA zone; returned instants
 * are UTC strings suitable for persistence. This function has no clock or I/O.
 */
export function calculateSubscriptionPeriod(confirmedAt: string, timeZone: string): SubscriptionPeriod {
  const start = parseConfirmedAt(confirmedAt);
  if (typeof timeZone !== "string" || !timeZone.trim()) throw new TypeError("An explicit IANA time zone is required");

  const [year, month, day, hour, minute, second] = localParts(start, timeZone);
  const nextMonthIndex = month!; // 1-based current month is the 0-based next month index.
  const nextYear = year! + Math.floor(nextMonthIndex / 12);
  const normalizedMonth = nextMonthIndex % 12;
  const lastDay = new Date(Date.UTC(nextYear, normalizedMonth + 1, 0)).getUTCDate();
  const end = localDateTimeToUtc(
    [nextYear, normalizedMonth + 1, Math.min(day!, lastDay), hour!, minute!, second!],
    start.getUTCMilliseconds(),
    timeZone,
  );
  return { startsAt: start.toISOString(), endsAt: end.toISOString() };
}

/** Tests an instant against the contract's inclusive-start, exclusive-end bounds. */
export function isSubscriptionPeriodActive(period: SubscriptionPeriod, at: string): boolean {
  const instant = parseConfirmedAt(at).getTime();
  const start = parseConfirmedAt(period.startsAt).getTime();
  const end = parseConfirmedAt(period.endsAt).getTime();
  if (end <= start) throw new RangeError("Subscription period end must follow its start");
  return instant >= start && instant < end;
}
