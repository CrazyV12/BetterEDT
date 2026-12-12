import { canonicalizeGroupKey } from '../ics/normalizer';
import { GroupOption } from '../sync/filterEngine';
import { CourseEvent, ParsedCalendar } from '../types';
import { buildGroupHierarchy, GroupFolder } from './groupHierarchy';

/**
 * In-memory inverted index built ONCE per parsed calendar so that:
 * - Filtering events by selected groups runs in O(k) instead of scanning 11,000+ events.
 * - Group folder/subfolder hierarchy is precomputed once.
 * - Instant search over 2,500+ groups works in < 2ms.
 */
export interface ScheduleIndex {
  calendar: ParsedCalendar;
  events: CourseEvent[];
  eventsByGroupKey: Map<string, number[]>;
  groupOptions: GroupOption[];
  groupOptionByKey: Map<string, GroupOption>;
  groupTree: GroupFolder[];
}

export function buildScheduleIndex(calendar: ParsedCalendar): ScheduleIndex {
  const { events } = calendar;
  const eventsByGroupKey = new Map<string, number[]>();
  const groupOptionByKey = new Map<string, GroupOption>();

  for (let i = 0; i < events.length; i += 1) {
    const ev = events[i]!;
    const seenInEvent = new Set<string>();
    for (const g of ev.groups) {
      if (seenInEvent.has(g.canonicalKey)) continue;
      seenInEvent.add(g.canonicalKey);

      let list = eventsByGroupKey.get(g.canonicalKey);
      if (!list) {
        list = [];
        eventsByGroupKey.set(g.canonicalKey, list);
      }
      list.push(i);

      const opt = groupOptionByKey.get(g.canonicalKey);
      if (opt) {
        opt.eventCount += 1;
      } else {
        groupOptionByKey.set(g.canonicalKey, {
          ...g,
          eventCount: 1,
        });
      }
    }
  }

  const groupOptions = Array.from(groupOptionByKey.values()).sort((a, b) =>
    a.label.localeCompare(b.label, 'fr', {
      numeric: true,
      sensitivity: 'base',
    }),
  );

  const groupTree = buildGroupHierarchy(groupOptions, eventsByGroupKey, events);

  return {
    calendar,
    events,
    eventsByGroupKey,
    groupOptions,
    groupOptionByKey,
    groupTree,
  };
}

/**
 * Fast O(k) query returning chronologically sorted CourseEvents matching at least one
 * of the selected canonical group keys.
 *
 * Returns [] when selectedGroupKeys is empty (by design: the user chooses their groups first).
 */
export function queryEventsByGroups(
  index: ScheduleIndex | null,
  selectedGroupKeys: string[],
): CourseEvent[] {
  if (!index || selectedGroupKeys.length === 0) {
    return [];
  }

  const { events, eventsByGroupKey } = index;

  // Fast path: single group selected (already sorted in events order!)
  if (selectedGroupKeys.length === 1) {
    const indices = eventsByGroupKey.get(selectedGroupKeys[0]!);
    if (!indices || indices.length === 0) return [];
    const result = new Array<CourseEvent>(indices.length);
    for (let i = 0; i < indices.length; i += 1) {
      result[i] = events[indices[i]!]!;
    }
    return result;
  }

  // Multi-group path: deduplicate via typed Uint8Array bitset & collect in chronological order
  const seen = new Uint8Array(events.length);
  const matchedIndices: number[] = [];
  for (const key of selectedGroupKeys) {
    const indices = eventsByGroupKey.get(key);
    if (!indices) continue;
    for (let i = 0; i < indices.length; i += 1) {
      const idx = indices[i]!;
      if (seen[idx] === 0) {
        seen[idx] = 1;
        matchedIndices.push(idx);
      }
    }
  }

  matchedIndices.sort((a, b) => a - b);
  const result = new Array<CourseEvent>(matchedIndices.length);
  for (let i = 0; i < matchedIndices.length; i += 1) {
    result[i] = events[matchedIndices[i]!]!;
  }
  return result;
}

/**
 * Groups an already-filtered event list by Europe/Paris dateKey (YYYY-MM-DD) for O(1) day/week lookups.
 */
export function groupEventsByDate(
  events: CourseEvent[],
): Map<string, CourseEvent[]> {
  const byDate = new Map<string, CourseEvent[]>();
  for (let i = 0; i < events.length; i += 1) {
    const ev = events[i]!;
    let bucket = byDate.get(ev.start.dateKey);
    if (!bucket) {
      bucket = [];
      byDate.set(ev.start.dateKey, bucket);
    }
    bucket.push(ev);
  }
  return byDate;
}

/**
 * Accent-insensitive multi-token search over group options.
 */
export function searchGroupOptions(
  groupOptions: GroupOption[],
  query: string,
): GroupOption[] {
  const normalized = canonicalizeGroupKey(query);
  if (!normalized) {
    return groupOptions;
  }
  const tokens = normalized.split(' ').filter((t) => t.length > 0);
  if (tokens.length === 0) {
    return groupOptions;
  }
  return groupOptions.filter((g) => {
    for (let i = 0; i < tokens.length; i += 1) {
      if (!g.canonicalKey.includes(tokens[i]!)) {
        return false;
      }
    }
    return true;
  });
}
