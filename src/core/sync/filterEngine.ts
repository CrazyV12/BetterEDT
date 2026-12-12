import { CourseEvent, GroupInfo } from '../types';

export interface GroupOption extends GroupInfo {
  eventCount: number;
}

/**
 * Computes all selectable formations/groups from events with their occurrence count.
 */
export function extractGroupOptions(events: CourseEvent[]): GroupOption[] {
  const counts = new Map<string, GroupOption>();

  for (const ev of events) {
    const seenInEvent = new Set<string>();
    for (const g of ev.groups) {
      if (seenInEvent.has(g.canonicalKey)) continue;
      seenInEvent.add(g.canonicalKey);

      const existing = counts.get(g.canonicalKey);
      if (existing) {
        existing.eventCount += 1;
      } else {
        counts.set(g.canonicalKey, {
          ...g,
          eventCount: 1,
        });
      }
    }
  }

  return Array.from(counts.values()).sort((a, b) =>
    a.label.localeCompare(b.label, 'fr', { numeric: true, sensitivity: 'base' }),
  );
}

/**
 * Filters events by selected canonical group keys.
 * When selectedGroupKeys is empty, returns all events unfiltered.
 */
export function filterEventsByGroups(
  events: CourseEvent[],
  selectedGroupKeys: string[],
): CourseEvent[] {
  if (selectedGroupKeys.length === 0) {
    return events;
  }
  const selectedSet = new Set(selectedGroupKeys);
  return events.filter((ev) =>
    ev.groups.some((g) => selectedSet.has(g.canonicalKey)),
  );
}
