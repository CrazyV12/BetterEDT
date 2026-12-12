import { ParisDateTime } from '../types';

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/**
 * Returns the day of month (1..31) of the last Sunday of the given month (monthIndex: 0=Jan..11=Dec).
 */
function getLastSundayOfMonth(year: number, monthIndex: number): number {
  const lastDayDate = new Date(Date.UTC(year, monthIndex + 1, 0));
  const lastDay = lastDayDate.getUTCDate();
  const dayOfWeek = lastDayDate.getUTCDay(); // 0 = Sunday
  return lastDay - dayOfWeek;
}

/**
 * Computes the Europe/Paris UTC offset in minutes (+60 CET winter, +120 CEST summer)
 * for a given UTC epoch timestamp (ms), following the EU DST rules:
 * - Summer time starts on the last Sunday of March at 01:00 UTC (+120)
 * - Summer time ends on the last Sunday of October at 01:00 UTC (+60)
 *
 * Pure deterministic implementation that works identically on Node.js and Android Hermes
 * without relying on device locale or partial ICU tzdata builds.
 */
export function getParisOffsetMinutesForUtc(utcMs: number): number {
  const year = new Date(utcMs).getUTCFullYear();
  const marchLastSunday = getLastSundayOfMonth(year, 2);
  const octoberLastSunday = getLastSundayOfMonth(year, 9);

  const dstStartUtc = Date.UTC(year, 2, marchLastSunday, 1, 0, 0);
  const dstEndUtc = Date.UTC(year, 9, octoberLastSunday, 1, 0, 0);

  return utcMs >= dstStartUtc && utcMs < dstEndUtc ? 120 : 60;
}

/**
 * Converts a UTC epoch timestamp (ms) into a structured ParisDateTime object.
 */
export function utcMsToParisDateTime(utcMs: number): ParisDateTime {
  const offsetMinutes = getParisOffsetMinutesForUtc(utcMs);
  const parisDate = new Date(utcMs + offsetMinutes * 60_000);

  const year = parisDate.getUTCFullYear();
  const month = parisDate.getUTCMonth() + 1;
  const day = parisDate.getUTCDate();
  const hour = parisDate.getUTCHours();
  const minute = parisDate.getUTCMinutes();
  const second = parisDate.getUTCSeconds();
  const dayOfWeek = parisDate.getUTCDay();

  const offsetHours = Math.floor(offsetMinutes / 60);
  const offsetSign = offsetMinutes >= 0 ? '+' : '-';
  const offsetStr = `${offsetSign}${pad2(Math.abs(offsetHours))}:00`;

  const dateKey = `${year}-${pad2(month)}-${pad2(day)}`;
  const timeLabel = `${pad2(hour)}:${pad2(minute)}`;
  const isoParis = `${dateKey}T${timeLabel}:${pad2(second)}${offsetStr}`;
  const isoUtc = new Date(utcMs).toISOString();

  return {
    isoUtc,
    isoParis,
    dateKey,
    year,
    month,
    day,
    hour,
    minute,
    second,
    dayOfWeek,
    offsetMinutes,
    timeLabel,
  };
}

/**
 * Converts wall-clock Europe/Paris components into UTC epoch milliseconds.
 */
export function parisComponentsToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second = 0,
): number {
  // Approximate UTC assuming winter (+60), then refine once using exact offset.
  const guessUtc = Date.UTC(year, month - 1, day, hour, minute, second) - 60 * 60_000;
  const offset = getParisOffsetMinutesForUtc(guessUtc);
  const refinedUtc = Date.UTC(year, month - 1, day, hour, minute, second) - offset * 60_000;
  const verifyOffset = getParisOffsetMinutesForUtc(refinedUtc);
  return Date.UTC(year, month - 1, day, hour, minute, second) - verifyOffset * 60_000;
}

const ICS_DATETIME_RE =
  /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/i;

/**
 * Parses an iCalendar timestamp (e.g. "20261215T064500Z" or "20261215T074500")
 * and converts it into a Europe/Paris ParisDateTime.
 */
export function parseIcsTimestampToParis(raw: string): ParisDateTime {
  const match = ICS_DATETIME_RE.exec(raw.trim());
  if (!match) {
    throw new Error(`Format de date iCalendar invalide : "${raw}"`);
  }

  const year = Number.parseInt(match[1]!, 10);
  const month = Number.parseInt(match[2]!, 10);
  const day = Number.parseInt(match[3]!, 10);
  const hour = match[4] ? Number.parseInt(match[4], 10) : 0;
  const minute = match[5] ? Number.parseInt(match[5], 10) : 0;
  const second = match[6] ? Number.parseInt(match[6], 10) : 0;
  const isUtc = Boolean(match[7]);

  const utcMs = isUtc
    ? Date.UTC(year, month - 1, day, hour, minute, second)
    : parisComponentsToUtcMs(year, month, day, hour, minute, second);

  return utcMsToParisDateTime(utcMs);
}

/**
 * Parses an optional ICS UTC timestamp into an ISO-8601 UTC string, or null if absent/invalid.
 */
export function parseOptionalIcsUtc(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }
  try {
    return parseIcsTimestampToParis(raw).isoUtc;
  } catch {
    return null;
  }
}

/**
 * Parses ADE's "(Updated :dd/MM/yyyy HH:mm)" local Europe/Paris date into ISO UTC.
 */
export function parseAdeUpdatedDateToUtc(
  day: number,
  month: number,
  year: number,
  hour: number,
  minute: number,
): string {
  const utcMs = parisComponentsToUtcMs(year, month, day, hour, minute, 0);
  return new Date(utcMs).toISOString();
}
