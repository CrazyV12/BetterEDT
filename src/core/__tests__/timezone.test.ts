import { describe, expect, it } from 'vitest';
import {
  getParisOffsetMinutesForUtc,
  parseAdeUpdatedDateToUtc,
  parseIcsTimestampToParis,
} from '../ics/timezone';

describe('Europe/Paris timezone conversion (CET / CEST)', () => {
  it('converts winter UTC timestamps (CET, UTC+1)', () => {
    const dt = parseIcsTimestampToParis('20261215T064500Z');
    expect(dt.dateKey).toBe('2026-12-15');
    expect(dt.timeLabel).toBe('07:45');
    expect(dt.offsetMinutes).toBe(60);
    expect(dt.isoParis).toBe('2026-12-15T07:45:00+01:00');
    expect(dt.dayOfWeek).toBe(2); // Tuesday
  });

  it('converts summer UTC timestamps (CEST, UTC+2)', () => {
    const dt = parseIcsTimestampToParis('20260715T141200Z');
    expect(dt.dateKey).toBe('2026-07-15');
    expect(dt.timeLabel).toBe('16:12');
    expect(dt.offsetMinutes).toBe(120);
    expect(dt.isoParis).toBe('2026-07-15T16:12:00+02:00');
  });

  it('handles exact spring-forward DST transition (last Sunday of March 2026: March 29 at 01:00 UTC)', () => {
    const justBefore = parseIcsTimestampToParis('20260329T005900Z');
    expect(justBefore.offsetMinutes).toBe(60);
    expect(justBefore.timeLabel).toBe('01:59');

    const atTransition = parseIcsTimestampToParis('20260329T010000Z');
    expect(atTransition.offsetMinutes).toBe(120);
    expect(atTransition.timeLabel).toBe('03:00');
  });

  it('handles exact fall-back DST transition (last Sunday of October 2026: October 25 at 01:00 UTC)', () => {
    const justBefore = parseIcsTimestampToParis('20261025T005900Z');
    expect(justBefore.offsetMinutes).toBe(120);
    expect(justBefore.timeLabel).toBe('02:59');

    const atTransition = parseIcsTimestampToParis('20261025T010000Z');
    expect(atTransition.offsetMinutes).toBe(60);
    expect(atTransition.timeLabel).toBe('02:00');
  });

  it('matches ADE Updated local timestamps to UTC in both winter and summer', () => {
    // From ADECal.ics event 1: (Updated :15/07/2026 16:12) <-> LAST-MODIFIED:20260715T141200Z
    expect(parseAdeUpdatedDateToUtc(15, 7, 2026, 16, 12)).toBe(
      '2026-07-15T14:12:00.000Z',
    );
    // From ADECal.ics event 2: (Updated :07/12/2026 17:11) <-> LAST-MODIFIED:20261207T161100Z
    expect(parseAdeUpdatedDateToUtc(7, 12, 2026, 17, 11)).toBe(
      '2026-12-07T16:11:00.000Z',
    );
    expect(getParisOffsetMinutesForUtc(Date.UTC(2026, 6, 15, 14, 12, 0))).toBe(120);
    expect(getParisOffsetMinutesForUtc(Date.UTC(2026, 11, 7, 16, 11, 0))).toBe(60);
  });
});
