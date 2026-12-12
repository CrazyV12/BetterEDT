import { describe, expect, it } from 'vitest';
import {
  parseContentLine,
  parseRawIcs,
  unescapeIcsText,
  unfoldIcsLines,
} from '../ics/rawParser';

describe('rawParser (RFC 5545)', () => {
  it('unfolds CRLF and LF continuation lines consuming exactly one leading space or tab', () => {
    const sample = [
      'BEGIN:VCALENDAR',
      'DESCRIPTION:\\n\\nL2\r',
      '  MATHS Groupe 4\r',
      ' \tcontinued',
      ' (Updated\r',
      '  :08/12/2026 17:24)',
      'END:VCALENDAR',
    ].join('\n');

    const lines = unfoldIcsLines(sample);
    expect(lines).toEqual([
      'BEGIN:VCALENDAR',
      'DESCRIPTION:\\n\\nL2 MATHS Groupe 4\tcontinued(Updated :08/12/2026 17:24)',
      'END:VCALENDAR',
    ]);
  });

  it('unescapes RFC 5545 text escapes properly without double-unescaping backslashes', () => {
    expect(unescapeIcsText('Modéliser\\, Résoudre\\, Programmer')).toBe(
      'Modéliser, Résoudre, Programmer',
    );
    expect(unescapeIcsText('Line1\\nLine2\\NLine3')).toBe('Line1\nLine2\nLine3');
    expect(unescapeIcsText('A\\;B\\\\nC')).toBe('A;B\\nC');
  });

  it('parses properties with quoted parameters containing colons and semicolons', () => {
    const prop = parseContentLine(
      'DTSTART;TZID="Europe/Paris";X-NOTE="a:b;c":20261215T074500',
    );
    expect(prop).not.toBeNull();
    expect(prop?.name).toBe('DTSTART');
    expect(prop?.params['TZID']).toBe('Europe/Paris');
    expect(prop?.params['X-NOTE']).toBe('a:b;c');
    expect(prop?.rawValue).toBe('20261215T074500');
  });

  it('extracts calendar headers and VEVENT blocks cleanly', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'PRODID:-//ADE/version 6.0',
      'VERSION:2.0',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'UID:test-uid-1',
      'DTSTART:20261215T064500Z',
      'DTEND:20261215T081500Z',
      'SUMMARY:CM Techno Web',
      'LOCATION:IS_E005',
      'DESCRIPTION:\\n\\nL2 gA\\nLOISEAU YANNICK',
      'LAST-MODIFIED:20261207T161100Z',
      'SEQUENCE:42',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const parsed = parseRawIcs(ics);
    expect(parsed.prodId).toBe('-//ADE/version 6.0');
    expect(parsed.version).toBe('2.0');
    expect(parsed.method).toBe('PUBLISH');
    expect(parsed.events).toHaveLength(1);
    expect(parsed.events[0]?.uid).toBe('test-uid-1');
    expect(parsed.events[0]?.sequence).toBe(42);
    expect(parsed.events[0]?.description).toBe('\n\nL2 gA\nLOISEAU YANNICK');
  });
});
