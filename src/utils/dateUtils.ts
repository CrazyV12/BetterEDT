import { utcMsToParisDateTime } from '../core/ics/timezone';

const FRENCH_DAYS_SHORT = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const FRENCH_DAYS_LONG = [
  'Dimanche',
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
];
const FRENCH_MONTHS_SHORT = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];
const FRENCH_MONTHS_LONG = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function dateKeyToUtcDate(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map((p) => Number.parseInt(p, 10));
  return new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1));
}

export function utcDateToDateKey(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(
    date.getUTCDate(),
  )}`;
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const d = dateKeyToUtcDate(dateKey);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return utcDateToDateKey(d);
}

export function diffDaysBetweenDateKeys(
  fromDateKey: string,
  toDateKey: string,
): number {
  const fromMs = dateKeyToUtcDate(fromDateKey).getTime();
  const toMs = dateKeyToUtcDate(toDateKey).getTime();
  return Math.round((toMs - fromMs) / 86_400_000);
}

/**
 * Returns the Monday dateKey (YYYY-MM-DD) for the ISO week containing dateKey.
 */
export function getMondayOfWeek(dateKey: string): string {
  const d = dateKeyToUtcDate(dateKey);
  const dow = d.getUTCDay(); // 0=Sun..6=Sat
  const offsetToMonday = dow === 0 ? -6 : 1 - dow;
  return addDaysToDateKey(dateKey, offsetToMonday);
}

/**
 * Returns today's calendar dateKey (YYYY-MM-DD) in Europe/Paris timezone.
 */
export function getTodayParisDateKey(nowMs: number = Date.now()): string {
  return utcMsToParisDateTime(nowMs).dateKey;
}

/**
 * Returns the current minutes since midnight (0..1439) in Europe/Paris timezone.
 */
export function getCurrentParisMinutes(nowMs: number = Date.now()): number {
  const dt = utcMsToParisDateTime(nowMs);
  return dt.hour * 60 + dt.minute;
}

/**
 * Returns the 6 academic weekdays (Monday..Saturday) or 7 full days (Monday..Sunday)
 * of the week containing dateKey — always including empty days.
 */
export function getWeekDateKeys(dateKey: string, daysCount: 5 | 6 | 7 = 6): string[] {
  const monday = getMondayOfWeek(dateKey);
  const keys: string[] = [];
  for (let i = 0; i < daysCount; i += 1) {
    keys.push(addDaysToDateKey(monday, i));
  }
  return keys;
}

export function formatDayHeader(dateKey: string): string {
  const d = dateKeyToUtcDate(dateKey);
  const dayName = FRENCH_DAYS_LONG[d.getUTCDay()] ?? '';
  const dayNum = d.getUTCDate();
  const monthName = FRENCH_MONTHS_LONG[d.getUTCMonth()] ?? '';
  return `${dayName} ${dayNum} ${monthName} ${d.getUTCFullYear()}`;
}

export function formatShortDayPill(dateKey: string): {
  weekday: string;
  dayNum: string;
  month: string;
} {
  const d = dateKeyToUtcDate(dateKey);
  return {
    weekday: FRENCH_DAYS_SHORT[d.getUTCDay()] ?? '',
    dayNum: String(d.getUTCDate()),
    month: FRENCH_MONTHS_SHORT[d.getUTCMonth()] ?? '',
  };
}

export function formatWeekRangeLabel(dateKey: string): string {
  const monday = dateKeyToUtcDate(getMondayOfWeek(dateKey));
  const saturday = dateKeyToUtcDate(addDaysToDateKey(getMondayOfWeek(dateKey), 5));
  const mMonth = FRENCH_MONTHS_SHORT[monday.getUTCMonth()] ?? '';
  const sMonth = FRENCH_MONTHS_SHORT[saturday.getUTCMonth()] ?? '';

  if (monday.getUTCMonth() === saturday.getUTCMonth()) {
    return `${monday.getUTCDate()} – ${saturday.getUTCDate()} ${sMonth} ${saturday.getUTCFullYear()}`;
  }
  return `${monday.getUTCDate()} ${mMonth} – ${saturday.getUTCDate()} ${sMonth} ${saturday.getUTCFullYear()}`;
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h}h`;
  return `${h}h${pad2(m)}`;
}

export function formatMonthYear(dateKey: string): string {
  const d = dateKeyToUtcDate(dateKey);
  const monthName = FRENCH_MONTHS_LONG[d.getUTCMonth()] ?? '';
  const capitalized = monthName.charAt(0).toUpperCase() + monthName.slice(1);
  return `${capitalized} ${d.getUTCFullYear()}`;
}

export function getIsoWeekNumber(dateKey: string): number {
  const d = dateKeyToUtcDate(dateKey);
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
}

export function formatRelativeDayTitle(
  dateKey: string,
  todayDateKey: string,
): string {
  const tomorrowKey = addDaysToDateKey(todayDateKey, 1);
  const d = dateKeyToUtcDate(dateKey);
  const dayName = FRENCH_DAYS_LONG[d.getUTCDay()] ?? '';
  const dayNum = d.getUTCDate();
  const monthShort = FRENCH_MONTHS_SHORT[d.getUTCMonth()] ?? '';
  const monthLong = FRENCH_MONTHS_LONG[d.getUTCMonth()] ?? '';

  if (dateKey === todayDateKey) {
    return `Aujourd’hui · ${dayName} ${dayNum} ${monthShort}`;
  }
  if (dateKey === tomorrowKey) {
    return `Demain · ${dayName} ${dayNum} ${monthShort}`;
  }
  return `${dayName} ${dayNum} ${monthLong}`;
}

export function formatSyncTimestamp(isoUtc: string | null): string {
  if (!isoUtc) return 'Jamais actualisé';
  const d = new Date(isoUtc);
  if (Number.isNaN(d.getTime())) return 'Date inconnue';
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)} à ${pad2(
    d.getHours(),
  )}:${pad2(d.getMinutes())}`;
}
