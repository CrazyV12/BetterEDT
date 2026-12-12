import { describe, expect, it } from 'vitest';
import { parseAdeCalendar } from '../ics';
import { computeScheduleDiff, isRecentlyUpdatedEvent } from '../sync/diffEngine';

const BASE_ICS = [
  'BEGIN:VCALENDAR',
  'PRODID:-//ADE/version 6.0',
  'VERSION:2.0',
  'BEGIN:VEVENT',
  'DTSTAMP:20261211T180000Z',
  'DTSTART:20261215T064500Z',
  'DTEND:20261215T081500Z',
  'SUMMARY:Algèbre Linéaire TD L2 INFO Prep - gA (M)',
  'LOCATION:PME-B.0.08-TC',
  'DESCRIPTION:\\n\\nL2 gA\\nLECOUTRE CESAR\\n\\n(Updated :01/12/2026 10:00)',
  'UID:event-1',
  'LAST-MODIFIED:20261201T090000Z',
  'SEQUENCE:100',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTAMP:20261211T180000Z',
  'DTSTART:20261215T120000Z',
  'DTEND:20261215T133000Z',
  'SUMMARY:CM Langages',
  'LOCATION:G Amphi 2',
  'DESCRIPTION:\\n\\nL2 gA\\nRAYNAUD OLIVIER\\n\\n(Updated :01/12/2026 10:00)',
  'UID:event-2',
  'LAST-MODIFIED:20261201T090000Z',
  'SEQUENCE:200',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTAMP:20261211T180000Z',
  'DTSTART:20261216T080000Z',
  'DTEND:20261216T100000Z',
  'SUMMARY:Anglais',
  'LOCATION:IS_A104',
  'DESCRIPTION:\\n\\nL2 gA\\n\\n(Updated :01/12/2026 10:00)',
  'UID:event-3',
  'LAST-MODIFIED:20261201T090000Z',
  'SEQUENCE:300',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

const NEXT_ICS = [
  'BEGIN:VCALENDAR',
  'PRODID:-//ADE/version 6.0',
  'VERSION:2.0',
  'BEGIN:VEVENT',
  'DTSTAMP:20261212T100000Z',
  // Modified time AND room AND sequence/last-modified
  'DTSTART:20261215T083000Z',
  'DTEND:20261215T100000Z',
  'SUMMARY:Algèbre Linéaire TD L2 INFO Prep - gA (M)',
  'LOCATION:IS_E008',
  'DESCRIPTION:\\n\\nL2 gA\\nLECOUTRE CESAR\\n\\n(Updated :12/12/2026 09:30)',
  'UID:event-1',
  'LAST-MODIFIED:20261212T083000Z',
  'SEQUENCE:101',
  'END:VEVENT',
  'BEGIN:VEVENT',
  // Unchanged
  'DTSTAMP:20261212T100000Z',
  'DTSTART:20261215T120000Z',
  'DTEND:20261215T133000Z',
  'SUMMARY:CM Langages',
  'LOCATION:G Amphi 2',
  'DESCRIPTION:\\n\\nL2 gA\\nRAYNAUD OLIVIER\\n\\n(Updated :01/12/2026 10:00)',
  'UID:event-2',
  'LAST-MODIFIED:20261201T090000Z',
  'SEQUENCE:200',
  'END:VEVENT',
  // event-3 removed, event-4 added
  'BEGIN:VEVENT',
  'DTSTAMP:20261212T100000Z',
  'DTSTART:20261217T130000Z',
  'DTEND:20261217T150000Z',
  'SUMMARY:EVT Logique',
  'LOCATION:ST_SC AP_ AMPHI 3-TC',
  'DESCRIPTION:\\n\\nL2 gA\\nRAVINET CLEANTE\\n\\n(Updated :12/12/2026 09:45)',
  'UID:event-4',
  'LAST-MODIFIED:20261212T084500Z',
  'SEQUENCE:400',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

describe('diffEngine (UID / LAST-MODIFIED / SEQUENCE)', () => {
  it('detects added, removed, modified (with exact room & schedule diffs), and unchanged events', () => {
    const prev = parseAdeCalendar(BASE_ICS).events;
    const next = parseAdeCalendar(NEXT_ICS).events;

    const diff = computeScheduleDiff(prev, next, '2026-12-12T10:00:00.000Z');

    expect(diff.hasChanges).toBe(true);
    expect(diff.unchangedCount).toBe(1);
    expect(diff.added.map((e) => e.uid)).toEqual(['event-4']);
    expect(diff.removed.map((e) => e.uid)).toEqual(['event-3']);
    expect(diff.modified).toHaveLength(1);

    const mod = diff.modified[0]!;
    expect(mod.uid).toBe('event-1');
    expect(mod.sequenceChanged).toBe(true);
    expect(mod.lastModifiedChanged).toBe(true);

    const fields = mod.changes.map((c) => c.field);
    expect(fields).toContain('time');
    expect(fields).toContain('rooms');

    const roomChange = mod.changes.find((c) => c.field === 'rooms');
    expect(roomChange?.before).toBe('PME-B.0.08');
    expect(roomChange?.after).toBe('IS E008');

    const timeChange = mod.changes.find((c) => c.field === 'time');
    expect(timeChange?.before).toBe('2026-12-15 07:45–09:15');
    expect(timeChange?.after).toBe('2026-12-15 09:30–11:00');
  });

  it('identifies recently updated events relative to a reference timestamp', () => {
    const next = parseAdeCalendar(NEXT_ICS).events;
    const ev1 = next.find((e) => e.uid === 'event-1')!;
    const ev2 = next.find((e) => e.uid === 'event-2')!;

    expect(isRecentlyUpdatedEvent(ev1, '2026-12-12T10:00:00.000Z', 72)).toBe(true);
    expect(isRecentlyUpdatedEvent(ev2, '2026-12-12T10:00:00.000Z', 72)).toBe(false);
  });
});
