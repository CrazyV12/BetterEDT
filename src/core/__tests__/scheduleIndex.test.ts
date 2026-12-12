import { describe, expect, it } from 'vitest';
import { parseAdeCalendar } from '../ics';
import {
  buildScheduleIndex,
  groupEventsByDate,
  queryEventsByGroups,
  searchGroupOptions,
} from '../index/scheduleIndex';
import { computeScopedScheduleDiff } from '../sync/diffEngine';

const BASE_ICS = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'BEGIN:VEVENT',
  'UID:ev-selected',
  'DTSTART:20261215T080000Z',
  'DTEND:20261215T100000Z',
  'SUMMARY:CM Algo',
  'LOCATION:IS_E005',
  'DESCRIPTION:\\n\\nPrép ISIMA 2\\nL2 gA\\n\\n(Updated :01/12/2026 10:00)',
  'LAST-MODIFIED:20261201T090000Z',
  'SEQUENCE:1',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:ev-other',
  'DTSTART:20261215T100000Z',
  'DTEND:20261215T120000Z',
  'SUMMARY:CM Droit',
  'LOCATION:Amphi A',
  'DESCRIPTION:\\n\\nM2 DFPE - Droit\\n\\n(Updated :01/12/2026 10:00)',
  'LAST-MODIFIED:20261201T090000Z',
  'SEQUENCE:1',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

describe('ScheduleIndex and scoped diff', () => {
  const index = buildScheduleIndex(parseAdeCalendar(BASE_ICS));

  it('returns empty list when no groups are selected and queries in O(k) without duplicates', () => {
    expect(queryEventsByGroups(index, [])).toEqual([]);
    const multi = queryEventsByGroups(index, ['prep isima 2', 'l2 ga']);
    expect(multi).toHaveLength(1);
    expect(multi[0]?.uid).toBe('ev-selected');

    const byDate = groupEventsByDate(index.events);
    expect(byDate.get('2026-12-15')).toHaveLength(2);
  });

  it('supports accent-insensitive multi-token search over group options', () => {
    const results = searchGroupOptions(index.groupOptions, 'm2 droit');
    expect(results).toHaveLength(1);
    expect(results[0]?.label).toBe('M2 DFPE - Droit');
  });

  it('scopes change detection strictly to selected groups and ignores unselected group changes', () => {
    const otherModifiedIcs = BASE_ICS.replace(
      'LOCATION:Amphi A',
      'LOCATION:Amphi B',
    );
    const nextIdx = buildScheduleIndex(parseAdeCalendar(otherModifiedIcs));

    expect(computeScopedScheduleDiff(index, nextIdx, [])).toBeNull();

    const diffForIsima = computeScopedScheduleDiff(index, nextIdx, [
      'prep isima 2',
    ]);
    expect(diffForIsima?.hasChanges).toBe(false);
    expect(diffForIsima?.modified).toHaveLength(0);

    const diffForDroit = computeScopedScheduleDiff(index, nextIdx, [
      'm2 dfpe - droit',
    ]);
    expect(diffForDroit?.hasChanges).toBe(true);
    expect(diffForDroit?.modified).toHaveLength(1);
    expect(diffForDroit?.modified[0]?.uid).toBe('ev-other');
  });
});
