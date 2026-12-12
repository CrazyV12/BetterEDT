import { RawIcsCalendar, RawIcsEvent, RawIcsProperty } from '../types';

/**
 * Unfolds iCalendar lines according to RFC 5545 Section 3.1:
 * Any CRLF (or LF) immediately followed by a single linear whitespace character
 * (SPACE or HTAB) is removed. Only ONE leading space/tab is consumed so that
 * meaningful spaces at the start of a folded continuation are preserved.
 */
export function unfoldIcsLines(icsContent: string): string[] {
  const normalized = icsContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const unfolded = normalized.replace(/\n[ \t]/g, '');
  return unfolded.split('\n');
}

/**
 * Unescapes RFC 5545 TEXT escape sequences (\n, \N, \,, \;, \\).
 */
export function unescapeIcsText(input: string): string {
  let result = '';
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === '\\' && i + 1 < input.length) {
      const next = input[i + 1];
      if (next === 'n' || next === 'N') {
        result += '\n';
        i += 1;
        continue;
      }
      if (next === ',' || next === ';' || next === '\\') {
        result += next;
        i += 1;
        continue;
      }
    }
    result += ch;
  }
  return result;
}

/**
 * Parses a single unfolded RFC 5545 content line into name, params, rawValue, and unescaped value.
 * Returns null for empty or malformed lines without a colon delimiter.
 */
export function parseContentLine(line: string): RawIcsProperty | null {
  if (!line || line.trim().length === 0) {
    return null;
  }

  let inQuotes = false;
  let colonIndex = -1;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ':' && !inQuotes) {
      colonIndex = i;
      break;
    }
  }

  if (colonIndex === -1) {
    return null;
  }

  const headerPart = line.slice(0, colonIndex);
  const rawValue = line.slice(colonIndex + 1);

  const segments: string[] = [];
  let current = '';
  inQuotes = false;
  for (let i = 0; i < headerPart.length; i += 1) {
    const ch = headerPart[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      current += ch;
    } else if (ch === ';' && !inQuotes) {
      segments.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  segments.push(current);

  const name = (segments[0] ?? '').trim().toUpperCase();
  if (!name) {
    return null;
  }

  const params: Record<string, string> = {};
  for (let i = 1; i < segments.length; i += 1) {
    const seg = segments[i] ?? '';
    const eqIndex = seg.indexOf('=');
    if (eqIndex !== -1) {
      const key = seg.slice(0, eqIndex).trim().toUpperCase();
      let val = seg.slice(eqIndex + 1).trim();
      if (val.startsWith('"') && val.endsWith('"') && val.length >= 2) {
        val = val.slice(1, -1);
      }
      params[key] = val;
    }
  }

  return {
    name,
    params,
    rawValue,
    value: unescapeIcsText(rawValue),
  };
}

/**
 * Parses an iCalendar string into raw calendar metadata and raw VEVENT blocks.
 * Strictly separated from domain normalization (ADE-specific semantics).
 */
export function parseRawIcs(icsContent: string): RawIcsCalendar {
  const lines = unfoldIcsLines(icsContent);

  let prodId: string | null = null;
  let version: string | null = null;
  let method: string | null = null;
  let calScale: string | null = null;
  const events: RawIcsEvent[] = [];

  let inEvent = false;
  let currentProps: Record<string, RawIcsProperty> = {};

  for (const line of lines) {
    const prop = parseContentLine(line);
    if (!prop) {
      continue;
    }

    if (prop.name === 'BEGIN' && prop.value.trim().toUpperCase() === 'VEVENT') {
      inEvent = true;
      currentProps = {};
      continue;
    }

    if (prop.name === 'END' && prop.value.trim().toUpperCase() === 'VEVENT') {
      if (inEvent) {
        const dtStartProp = currentProps['DTSTART'];
        const dtEndProp = currentProps['DTEND'];
        const uid = currentProps['UID']?.value.trim() ?? '';
        const dtStart = dtStartProp?.rawValue.trim() ?? '';
        const dtEnd = dtEndProp?.rawValue.trim() ?? '';

        if (uid && dtStart && dtEnd) {
          const seqRaw = currentProps['SEQUENCE']?.rawValue.trim() ?? '0';
          const parsedSeq = Number.parseInt(seqRaw, 10);

          events.push({
            uid,
            summary: currentProps['SUMMARY']?.value ?? '',
            location: currentProps['LOCATION']?.value ?? '',
            description: currentProps['DESCRIPTION']?.value ?? '',
            dtStart,
            dtEnd,
            dtStamp: currentProps['DTSTAMP']?.rawValue.trim() ?? null,
            created: currentProps['CREATED']?.rawValue.trim() ?? null,
            lastModified: currentProps['LAST-MODIFIED']?.rawValue.trim() ?? null,
            sequence: Number.isNaN(parsedSeq) ? 0 : parsedSeq,
            dtStartTzid: dtStartProp?.params['TZID'],
            dtEndTzid: dtEndProp?.params['TZID'],
            properties: currentProps,
          });
        }
      }
      inEvent = false;
      currentProps = {};
      continue;
    }

    if (inEvent) {
      currentProps[prop.name] = prop;
    } else {
      switch (prop.name) {
        case 'PRODID':
          prodId = prop.value.trim();
          break;
        case 'VERSION':
          version = prop.value.trim();
          break;
        case 'METHOD':
          method = prop.value.trim();
          break;
        case 'CALSCALE':
          calScale = prop.value.trim();
          break;
        default:
          break;
      }
    }
  }

  return {
    prodId,
    version,
    method,
    calScale,
    events,
  };
}
