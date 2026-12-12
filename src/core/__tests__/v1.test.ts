import { describe, expect, it } from 'vitest';
import { V1_ICS } from '../../data/v1Ics';
import { parseAdeCalendar } from '../ics';

describe('Embedded offline preview calendar parsing', () => {
  const calendar = parseAdeCalendar(V1_ICS);

  it('parses all 9 events cleanly in chronological order', () => {
    expect(calendar.events).toHaveLength(9);
    expect(calendar.events[0]?.start.dateKey).toBe('2026-12-14');
    expect(calendar.events[calendar.events.length - 1]?.start.dateKey).toBe(
      '2026-12-18',
    );
    for (const ev of calendar.events) {
      expect(ev.subject.length).toBeGreaterThan(0);
      expect(ev.notes).toEqual([]);
      expect(ev.updatedAtLabel).not.toBeNull();
    }
  });
});
