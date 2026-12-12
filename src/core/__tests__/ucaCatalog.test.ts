import { describe, expect, it } from 'vitest';
import {
  getUcaBreadcrumb,
  getUcaCatalogIndex,
  getUcaNodeById,
  searchUcaCatalog,
} from '../uca/ucaCatalog';
import {
  buildUcaCalendarUrl,
  getAcademicYearBounds,
  parseUcaResourceIdsFromUrl,
} from '../uca/ucaUrlBuilder';

describe('UCA URL builder and official resource catalog', () => {
  it('computes the full academic year bounds for both autumn and spring dates', () => {
    expect(getAcademicYearBounds(new Date('2026-12-12T10:00:00Z'))).toEqual({
      firstDate: '2026-08-24',
      lastDate: '2027-08-23',
    });
    expect(getAcademicYearBounds(new Date('2027-03-15T10:00:00Z'))).toEqual({
      firstDate: '2026-08-24',
      lastDate: '2027-08-23',
    });
  });

  it('builds the full-year UCA anonymous_cal.jsp URL by default and supports nbWeeks override', () => {
    const fullYearUrl = buildUcaCalendarUrl([51820, 9973, 14675], {
      firstDate: '2026-08-24',
      lastDate: '2027-08-23',
      projectId: 4,
    });
    expect(fullYearUrl).toBe(
      'https://edt.uca.fr/jsp/custom/modules/plannings/anonymous_cal.jsp?resources=51820,9973,14675&firstDate=2026-08-24&lastDate=2027-08-23&calType=ical&projectId=4',
    );

    const weeksUrl = buildUcaCalendarUrl([51820, 9973, 14675], {
      nbWeeks: 4,
      projectId: 4,
    });
    expect(weeksUrl).toBe(
      'https://edt.uca.fr/jsp/custom/modules/plannings/anonymous_cal.jsp?resources=51820,9973,14675&nbWeeks=4&calType=ical&projectId=4',
    );
  });

  it('extracts resource IDs from an existing UCA URL', () => {
    expect(
      parseUcaResourceIdsFromUrl(
        'https://edt.uca.fr/jsp/custom/modules/plannings/anonymous_cal.jsp?resources=51820,9973,14675&nbWeeks=4&calType=ical&projectId=4',
      ),
    ).toEqual([51820, 9973, 14675]);
  });

  it('loads all 33 official UCA roots and resolves user formation IDs (51820, 9973, 14675)', () => {
    const idx = getUcaCatalogIndex();
    expect(idx.roots).toHaveLength(33);
    expect(idx.allNodes.length).toBeGreaterThan(13000);

    const n1 = getUcaNodeById(51820);
    const n2 = getUcaNodeById(9973);
    const n3 = getUcaNodeById(14675);

    expect(n1?.label).toBe('Prép ISIMA 2');
    expect(n2?.label).toBe('Prép ISIMA 2');
    expect(n3?.label).toBe('PREP ISIMA 2');

    // Breadcrumb gives full official UCA parent path
    const crumb = getUcaBreadcrumb(9973);
    expect(crumb.length).toBeGreaterThanOrEqual(2);
    expect(crumb[crumb.length - 1]?.id).toBe(9973);
  });

  it('searches across all 13,660 nodes accent-insensitively with parent paths', () => {
    const results = searchUcaCatalog('prep isima 2');
    const ids = results.map((r) => r.node.id);
    expect(ids).toContain(51820);
    expect(ids).toContain(9973);
    expect(ids).toContain(14675);
  });
});
