import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseAdeCalendar } from '../ics';
import {
  buildScheduleIndex,
  queryEventsByGroups,
  searchGroupOptions,
} from '../index/scheduleIndex';
import { computeScopedScheduleDiff } from '../sync/diffEngine';

const ADE_FULL_PATH = path.resolve(__dirname, '../../../ADE.ics');
const ADE_FULL_CONTENT = fs.readFileSync(ADE_FULL_PATH, 'utf8');

describe('ScheduleIndex, group folder hierarchy, and scoped diff', () => {
  const calendar = parseAdeCalendar(ADE_FULL_CONTENT);
  const index = buildScheduleIndex(calendar);

  it('returns an empty list when no groups are selected (onboarding state)', () => {
    expect(queryEventsByGroups(index, [])).toEqual([]);
  });

  it('partitions every group in ADE.ics into a clean 2-level Folder -> Subfolder hierarchy without duplicates', () => {
    let totalInTree = 0;
    const seenKeys = new Set<string>();
    for (const folder of index.groupTree) {
      expect(folder.subfolders.length).toBeGreaterThan(0);
      for (const sub of folder.subfolders) {
        for (const g of sub.groups) {
          expect(seenKeys.has(g.canonicalKey)).toBe(false);
          seenKeys.add(g.canonicalKey);
          totalInTree += 1;
        }
      }
    }
    expect(totalInTree).toBe(index.groupOptions.length);

    const folderIds = index.groupTree.map((f) => f.id);
    expect(folderIds).toContain('licence');
    expect(folderIds).toContain('master');
    expect(folderIds).toContain('ingenieurs');
    expect(folderIds).toContain('iut_but');
    expect(folderIds).toContain('sante');

    // Verify BUT2 GEA - GC2F is under IUT & BUT (not Polytech)
    const iutFolder = index.groupTree.find((f) => f.id === 'iut_but')!;
    const iutKeys = new Set(
      iutFolder.subfolders.flatMap((s) => s.groups.map((g) => g.canonicalKey)),
    );
    expect(iutKeys.has('but2 gea - gc2f - 15 (1t241b)')).toBe(true);

    // Verify raw ADE internal numeric IDs and dots are filtered out
    expect(index.groupOptionByKey.has('.')).toBe(false);
    expect(index.groupOptionByKey.has('1789127040299')).toBe(false);
  });

  it('supports accent-insensitive multi-token search across 2,400+ groups', () => {
    const results = searchGroupOptions(index.groupOptions, 'm2 droit');
    expect(results.length).toBeGreaterThan(0);
    expect(
      results.some((g) => g.canonicalKey.includes('m2 dfpe - droit')),
    ).toBe(true);
  });

  it('scopes change detection strictly to selected groups and ignores unselected group changes', () => {
    const baseIcs = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:ev-selected',
      'DTSTART:20261215T080000Z',
      'DTEND:20261215T100000Z',
      'SUMMARY:CM Algo',
      'LOCATION:IS_E005',
      'DESCRIPTION:\\n\\nPrép ISIMA 2\\n\\n(Updated :01/12/2026 10:00)',
      'LAST-MODIFIED:20261201T090000Z',
      'SEQUENCE:1',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:ev-other',
      'DTSTART:20261215T100000Z',
      'DTEND:20261215T120000Z',
      'SUMMARY:CM Droit',
      'LOCATION:Amphi A',
      'DESCRIPTION:\\n\\nM2 Droit\\n\\n(Updated :01/12/2026 10:00)',
      'LAST-MODIFIED:20261201T090000Z',
      'SEQUENCE:1',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    // Only the UNSELECTED M2 Droit event changes room
    const otherModifiedIcs = baseIcs
      .replace('LOCATION:Amphi A', 'LOCATION:Amphi B')
      .replace('UID:ev-other\r\nDTSTART:20261215T100000Z', 'UID:ev-other\r\nDTSTART:20261215T100000Z');

    const prevIdx = buildScheduleIndex(parseAdeCalendar(baseIcs));
    const nextIdx = buildScheduleIndex(parseAdeCalendar(otherModifiedIcs));

    // 0 groups selected -> null diff
    expect(computeScopedScheduleDiff(prevIdx, nextIdx, [])).toBeNull();

    // Student only tracks "prep isima 2" -> change in M2 Droit produces NO diff
    const diffForIsima = computeScopedScheduleDiff(prevIdx, nextIdx, [
      'prep isima 2',
    ]);
    expect(diffForIsima?.hasChanges).toBe(false);
    expect(diffForIsima?.modified).toHaveLength(0);

    // Student tracking "m2 droit" DOES see the room change
    const diffForDroit = computeScopedScheduleDiff(prevIdx, nextIdx, [
      'm2 droit',
    ]);
    expect(diffForDroit?.hasChanges).toBe(true);
    expect(diffForDroit?.modified).toHaveLength(1);
    expect(diffForDroit?.modified[0]?.uid).toBe('ev-other');
  });
});
