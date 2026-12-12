import { GroupInfo, ParsedCalendar } from '../types';
import { normalizeRawEvent, pickPreferredGroupLabel } from './normalizer';
import { parseRawIcs } from './rawParser';

export { parseRawIcs, unfoldIcsLines, unescapeIcsText, parseContentLine } from './rawParser';
export {
  getParisOffsetMinutesForUtc,
  utcMsToParisDateTime,
  parisComponentsToUtcMs,
  parseIcsTimestampToParis,
} from './timezone';
export {
  parseSummary,
  parseLocations,
  parseDescription,
  normalizeRawEvent,
  canonicalizeGroupKey,
} from './normalizer';

/**
 * End-to-end pipeline: parses raw ADE Campus iCalendar content into a normalized,
 * chronologically sorted ParsedCalendar with deduplicated group index.
 */
export function parseAdeCalendar(icsContent: string): ParsedCalendar {
  const rawCalendar = parseRawIcs(icsContent);

  const events = rawCalendar.events
    .map(normalizeRawEvent)
    .sort((a, b) => {
      const diff = Date.parse(a.start.isoUtc) - Date.parse(b.start.isoUtc);
      if (diff !== 0) return diff;
      return a.subject.localeCompare(b.subject, 'fr');
    });

  // Collect all unique formations/groups across the calendar using canonical keys
  const groupRegistry = new Map<string, GroupInfo>();
  for (const event of events) {
    for (const g of event.groups) {
      const existing = groupRegistry.get(g.canonicalKey);
      if (existing) {
        existing.label = pickPreferredGroupLabel(existing.label, g.label);
      } else {
        groupRegistry.set(g.canonicalKey, { ...g });
      }
    }
  }

  // Harmonize each event's group labels with the preferred canonical label
  for (const event of events) {
    for (const g of event.groups) {
      const preferred = groupRegistry.get(g.canonicalKey);
      if (preferred) {
        g.label = preferred.label;
      }
    }
  }

  const allGroups = Array.from(groupRegistry.values()).sort((a, b) =>
    a.label.localeCompare(b.label, 'fr', { numeric: true, sensitivity: 'base' }),
  );

  const exportedAtUtc = events[0]?.dtStampUtc ?? null;

  return {
    prodId: rawCalendar.prodId,
    exportedAtUtc,
    events,
    allGroups,
  };
}
