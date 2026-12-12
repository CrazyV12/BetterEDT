import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseAdeCalendar } from '../ics';
import { extractGroupOptions } from '../sync/filterEngine';

const ADE_FULL_PATH = path.resolve(__dirname, '../../../ADE.ics');
const ADE_FULL_CONTENT = fs.readFileSync(ADE_FULL_PATH, 'utf8');

describe('ADE.ics full UCA multi-component integration parsing', () => {
  const calendar = parseAdeCalendar(ADE_FULL_CONTENT);
  const groupOptions = extractGroupOptions(calendar.events);

  it('parses all 11,347 VEVENTs and ~2,500 UCA formations/groups quickly', () => {
    const rawEventCount = (ADE_FULL_CONTENT.match(/BEGIN:VEVENT/g) ?? []).length;
    expect(rawEventCount).toBe(11347);
    expect(calendar.events).toHaveLength(11347);
    expect(groupOptions.length).toBeGreaterThan(2450);
  });

  it('classifies single-letter groups (A, B, C, D) as groups rather than C programming language', () => {
    const cLangExam = calendar.events.find(
      (e) => e.rawSummary === 'EXAMEN Langage C GROUPE 1',
    );
    expect(cLangExam).toBeDefined();
    expect(cLangExam?.type).toBe('EXAMEN');
    expect(cLangExam?.tools).toEqual([]);
    expect(cLangExam?.groups.map((g) => g.label)).toEqual([
      'PIN',
      'A',
      'B',
      'C',
      'D',
    ]);
    expect(cLangExam?.teachers).toEqual(['PODLYSKI FABRICE']);
  });

  it('recognizes R and RStudio tools on M1 STD statistics TP without misclassifying teacher', () => {
    const statsTp = calendar.events.find(
      (e) =>
        e.rawSummary === 'Statistiques : Estimation - Tests (TP)' &&
        e.tools.includes('RStudio'),
    );
    expect(statsTp).toBeDefined();
    expect(statsTp?.type).toBe('TP');
    expect(statsTp?.tools).toEqual(['RStudio', 'R']);
    expect(statsTp?.teachers).toEqual(['AARON CATHERINE']);
    expect(statsTp?.groups.map((g) => g.label)).toEqual(['M1 STD']);
  });

  it('handles IUT/BUT SAE courses, placeholder "Intervenant à préciser", and multi-rooms', () => {
    const sae = calendar.events.find(
      (e) => e.uid === 'ADE60323032362d323032372d5543412d33333331372d302d3132',
    );
    expect(sae).toBeDefined();
    expect(sae?.type).toBe('TP');
    expect(sae?.groups.map((g) => g.label)).toEqual(['3ATP3']);
    expect(sae?.teachers).toEqual([]); // "Intervenant à préciser" filtered out cleanly
    expect(sae?.rooms.map((r) => r.name)).toEqual(['B4', 'B1bis']);
  });

  it('extracts CAVILAM, Law M2 formations, Polytech, and spaced-particle teacher names', () => {
    const groupKeys = new Set(groupOptions.map((g) => g.canonicalKey));
    expect(groupKeys.has('cavilam')).toBe(true);
    expect(
      groupKeys.has(
        'm2 dfpe - droit du financement et du patrimoine des entreprises',
      ),
    ).toBe(true);
    expect(groupKeys.has('m2 polytech')).toBe(true);
    expect(groupKeys.has('crfpa specialite droit civil')).toBe(true);

    const allTeachers = new Set(calendar.events.flatMap((e) => e.teachers));
    expect(allTeachers.has('D AGOSTINO LAURE')).toBe(true);
    expect(allTeachers.has('LE FLOC H SEBASTIEN')).toBe(true);
    expect(allTeachers.has('ANTUNES PEREIRA FREIRE VILA RE Leonor')).toBe(true);
    // Ensure formations with uppercase prefixes are NOT misclassified as teachers
    expect(allTeachers.has('CRFPA Spécialité Droit civil')).toBe(false);
    expect(allTeachers.has('RESERVATION ECOLE DE DROIT')).toBe(false);
    expect(allTeachers.has('PROMO ENTIERE')).toBe(false);
  });
});
