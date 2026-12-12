export const UCA_CALENDAR_BASE_URL =
  'https://edt.uca.fr/jsp/custom/modules/plannings/anonymous_cal.jsp';

export const DEFAULT_UCA_PROJECT_ID = 4;
export const MAX_UCA_RESOURCES = 15;

export interface UcaUrlOptions {
  projectId?: number;
  firstDate?: string;
  lastDate?: string;
  /** Optional legacy sliding window in weeks; when omitted, the full academic year is requested. */
  nbWeeks?: number;
}

/**
 * Computes the current French university academic year date bounds (late August -> late August).
 * Example: for December 2026 or March 2027 -> { firstDate: "2026-08-24", lastDate: "2027-08-23" }.
 */
export function getAcademicYearBounds(now: Date = new Date()): {
  firstDate: string;
  lastDate: string;
} {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1; // 1..12
  const startYear = month >= 8 ? year : year - 1;
  return {
    firstDate: `${startYear}-08-24`,
    lastDate: `${startYear + 1}-08-23`,
  };
}

/**
 * Builds the official UCA anonymous iCalendar (.ics) export URL for the selected resource IDs.
 * By default requests the ENTIRE academic year via firstDate & lastDate.
 */
export function buildUcaCalendarUrl(
  resourceIds: number[],
  options: UcaUrlOptions = {},
): string {
  const uniqueIds = Array.from(
    new Set(resourceIds.filter((id) => Number.isInteger(id) && id > 0)),
  );
  if (uniqueIds.length === 0) {
    throw new Error('Au moins un groupe doit être sélectionné.');
  }
  if (uniqueIds.length > MAX_UCA_RESOURCES) {
    throw new Error(
      `Maximum ${MAX_UCA_RESOURCES} groupes peuvent être synchronisés simultanément.`,
    );
  }

  const projectId = options.projectId ?? DEFAULT_UCA_PROJECT_ID;

  if (typeof options.nbWeeks === 'number' && options.nbWeeks > 0) {
    return `${UCA_CALENDAR_BASE_URL}?resources=${uniqueIds.join(
      ',',
    )}&nbWeeks=${options.nbWeeks}&calType=ical&projectId=${projectId}`;
  }

  const bounds = getAcademicYearBounds();
  const firstDate = options.firstDate ?? bounds.firstDate;
  const lastDate = options.lastDate ?? bounds.lastDate;

  return `${UCA_CALENDAR_BASE_URL}?resources=${uniqueIds.join(
    ',',
  )}&firstDate=${firstDate}&lastDate=${lastDate}&calType=ical&projectId=${projectId}`;
}

/**
 * Extracts numeric resource IDs from an existing UCA anonymous_cal.jsp URL, or returns null.
 */
export function parseUcaResourceIdsFromUrl(url: string): number[] | null {
  try {
    const match = /[?&]resources=([\d,]+)/i.exec(url);
    if (!match || !match[1]) return null;
    const ids = match[1]
      .split(',')
      .map((s) => Number.parseInt(s, 10))
      .filter((n) => Number.isInteger(n) && n > 0);
    return ids.length > 0 ? Array.from(new Set(ids)) : null;
  } catch {
    return null;
  }
}
