import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseAdeCalendar } from '../ics';

const V1_PATH = path.resolve(__dirname, '../../../v1.ics');
const V1_CONTENT = fs.readFileSync(V1_PATH, 'utf8');

describe('v1.ics personal formation schedule parsing', () => {
  const calendar = parseAdeCalendar(V1_CONTENT);

  it('parses all 9 events of v1.ics cleanly in chronological order', () => {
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
