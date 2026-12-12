import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseAdeCalendar } from '../ics';
import { extractGroupOptions, filterEventsByGroups } from '../sync/filterEngine';

const ADE_CAL_PATH = path.resolve(__dirname, '../../../ADECal.ics');
const ADE_CAL_CONTENT = fs.readFileSync(ADE_CAL_PATH, 'utf8');

describe('ADECal.ics full integration parsing', () => {
  const calendar = parseAdeCalendar(ADE_CAL_CONTENT);

  it('parses every VEVENT from ADECal.ics without losing any event', () => {
    const rawEventCount = (ADE_CAL_CONTENT.match(/BEGIN:VEVENT/g) ?? []).length;
    expect(rawEventCount).toBe(63);
    expect(calendar.events).toHaveLength(rawEventCount);
    expect(calendar.prodId).toBe('-//ADE/version 6.0');
  });

  it('sorts events chronologically and ensures every event has valid times, UID, subject, groups, and update date', () => {
    for (let i = 0; i < calendar.events.length; i += 1) {
      const ev = calendar.events[i]!;
      expect(ev.uid.length).toBeGreaterThan(10);
      expect(ev.subject.length).toBeGreaterThan(0);
      expect(ev.durationMinutes).toBeGreaterThan(0);
      expect(ev.groups.length).toBeGreaterThan(0);
      expect(ev.updatedAtLabel).not.toBeNull();
      expect(ev.lastModifiedUtc).not.toBeNull();
      expect(ev.notes).toEqual([]); // No unclassified leftover lines in ADECal.ics

      if (i > 0) {
        const prev = calendar.events[i - 1]!;
        expect(Date.parse(ev.start.isoUtc)).toBeGreaterThanOrEqual(
          Date.parse(prev.start.isoUtc),
        );
      }
    }
  });

  it('matches every event Updated timestamp with its LAST-MODIFIED UTC timestamp', () => {
    for (const ev of calendar.events) {
      expect(ev.updatedAtUtc).toBe(ev.lastModifiedUtc);
    }
  });

  it('extracts TD inline format, room suffix -TC, group, and teacher on Algèbre Linéaire', () => {
    const ev = calendar.events.find(
      (e) => e.uid === 'ADE60323032362d323032372d5543412d33333234342d31322d30',
    );
    expect(ev).toBeDefined();
    expect(ev?.type).toBe('TD');
    expect(ev?.rawType).toBe('TD');
    expect(ev?.subject).toBe('Algèbre Linéaire');
    expect(ev?.start.dateKey).toBe('2026-12-15');
    expect(ev?.start.timeLabel).toBe('07:45');
    expect(ev?.end.timeLabel).toBe('09:15');
    expect(ev?.rooms).toEqual([
      {
        raw: 'PME-B.0.08-TC',
        name: 'PME-B.0.08',
        building: 'PME',
        features: ['TC'],
        isPending: false,
      },
    ]);
    expect(ev?.groups.map((g) => g.label)).toEqual(['Prép ISIMA 2', 'L2 gA']);
    expect(ev?.teachers).toEqual(['LECOUTRE CESAR']);
    expect(ev?.updatedAtLabel).toBe('15/07/2026 16:12');
  });

  it('extracts multiple rooms with escaped commas and /COMODAL-PMR suffixes (EVT Algèbre Linéaire)', () => {
    const ev = calendar.events.find(
      (e) => e.uid === 'ADE60323032362d323032372d5543412d36373632312d302d30',
    );
    expect(ev).toBeDefined();
    expect(ev?.type).toBe('EXAMEN');
    expect(ev?.rawType).toBe('EVT');
    expect(ev?.isAmenagementExamen).toBe(false);
    expect(ev?.subject).toBe('Algèbre Linéaire');
    expect(ev?.rooms).toHaveLength(3);
    expect(ev?.rooms.map((r) => r.name)).toEqual([
      'ST SC AP Amphi 7',
      'ST SC AP Amphi 8',
      'ST SC AP Amphi 9',
    ]);
    expect(ev?.rooms[0]?.features).toEqual(['TC', 'COMODAL', 'PMR']);
    expect(ev?.teachers).toEqual([
      'TAILLEFER RACHEL',
      'CHABERT JEROME',
      'LECOUTRE CESAR',
      'ALAMICHEL LOUISE',
      'GILETTI THOMAS',
      'PICHEREAU ANNE',
    ]);
    expect(ev?.updatedAtLabel).toBe('08/12/2026 17:24');
  });

  it('handles AMENAGEMENT EXAMEN events without location and preserves exam flag', () => {
    const ev = calendar.events.find(
      (e) => e.uid === 'ADE60323032362d323032372d5543412d36383138322d302d30',
    );
    expect(ev).toBeDefined();
    expect(ev?.type).toBe('EXAMEN');
    expect(ev?.rawType).toBe('EVT');
    expect(ev?.isAmenagementExamen).toBe(true);
    expect(ev?.subject).toBe('Arithmétique et Cryptographie');
    expect(ev?.rooms).toEqual([]);
  });

  it('handles CC events and does not misclassify MI DOUBLE LICENCE as a teacher', () => {
    const ev = calendar.events.find(
      (e) => e.uid === 'ADE60323032362d323032372d5543412d3130353239362d302d30',
    );
    expect(ev).toBeDefined();
    expect(ev?.type).toBe('EXAMEN');
    expect(ev?.rawType).toBe('CC');
    expect(ev?.subject).toBe('Introduction à la programmation fonctionnelle');
    expect(ev?.rooms[0]?.name).toBe('ST SC AP Amphi 6');
    expect(ev?.rooms[0]?.features).toEqual(['TC', 'COMODAL', 'PMR']);
    expect(ev?.teachers).toEqual(['DANIEL YVES JEAN', 'GUITTON ALEXANDRE']);
    expect(ev?.groups.map((g) => g.label)).toContain('MI DOUBLE LICENCE');
  });

  it('extracts tools (Python, Windows) separately from groups and teachers', () => {
    const pythonTp = calendar.events.find(
      (e) => e.uid === 'ADE60323032362d323032372d5543412d33333833382d362d30',
    );
    expect(pythonTp?.type).toBe('TP');
    expect(pythonTp?.subject).toBe('Programmation Python');
    expect(pythonTp?.tools).toEqual(['Python']);
    expect(pythonTp?.teachers).toEqual(['VECIL FRANCESCO']);
    expect(pythonTp?.rooms).toHaveLength(2);
    expect(pythonTp?.rooms[0]?.name).toBe('SCI 002');
    expect(pythonTp?.rooms[1]?.isPending).toBe(true);
    expect(pythonTp?.rooms[1]?.name).toBe('Salle à préciser');

    const windowsTp = calendar.events.find(
      (e) => e.uid === 'ADE60323032362d323032372d5543412d39363539312d302d30',
    );
    expect(windowsTp?.type).toBe('TP');
    expect(windowsTp?.subject).toBe("Système d'information");
    expect(windowsTp?.tools).toEqual(['Windows']);
    expect(windowsTp?.teachers).toEqual(['PREVOST THOMAS']);
  });

  it('extracts mixed-case tutor names on Tutorat events', () => {
    const tutorat = calendar.events.find(
      (e) => e.uid === 'ADE60323032362d323032372d5543412d36363931382d302d30',
    );
    expect(tutorat?.type).toBe('TUTORAT');
    expect(tutorat?.rawType).toBe('TUTORAT');
    expect(tutorat?.subject).toBe('Tutorat - N2 et N3');
    expect(tutorat?.teachers).toEqual([
      'CREVON Stanislas',
      'MEHENNAOUI Nada yasmine',
      'LARGERON Jean-baptiste',
    ]);
  });

  it('unescapes commas in SUMMARY (Modéliser, Résoudre, Programmer) and deduplicates Prép/PREP ISIMA 2', () => {
    const ev = calendar.events.find(
      (e) => e.uid === 'ADE60323032362d323032372d5543412d35363333352d302d30',
    );
    expect(ev?.subject).toBe('Modéliser, Résoudre, Programmer');
    expect(ev?.groups).toHaveLength(1);
    expect(ev?.groups[0]?.label).toBe('Prép ISIMA 2');
    expect(ev?.groups[0]?.canonicalKey).toBe('prep isima 2');
    expect(ev?.teachers).toEqual(['LAFOREST CHRISTIAN']);
  });

  it('parses Examen terminal and Examen de substitution cleanly with 7 SCI rooms', () => {
    const terminal = calendar.events.find(
      (e) => e.uid === 'ADE60323032362d323032372d5543412d3130323132332d302d30',
    );
    expect(terminal?.type).toBe('EXAMEN');
    expect(terminal?.subject).toBe('Programmation Python (Maths, INFO, PHY)');
    expect(terminal?.rooms).toHaveLength(7);
    expect(terminal?.teachers).toHaveLength(5);

    const sub = calendar.events.find(
      (e) => e.uid === 'ADE60323032362d323032372d5543412d3130383831342d302d30',
    );
    expect(sub?.type).toBe('EXAMEN');
    expect(sub?.subject).toBe(
      'Programmation Python (Maths, INFO, PHY) — Substitution',
    );
    expect(sub?.rooms.map((r) => r.name)).toEqual(['SCI 007', 'SCI 008']);
  });

  it('supports canonical group filtering across Prép ISIMA 2 and PREP ISIMA 2', () => {
    const options = extractGroupOptions(calendar.events);
    const prepOptions = options.filter((o) => o.canonicalKey === 'prep isima 2');
    expect(prepOptions).toHaveLength(1);
    expect(prepOptions[0]?.label).toBe('Prép ISIMA 2');

    const filtered = filterEventsByGroups(calendar.events, ['prep isima 2']);
    // Includes both CM Techno Web Client (PREP ISIMA 2) and Algèbre Linéaire (Prép ISIMA 2)
    expect(filtered.length).toBeGreaterThan(20);
    expect(filtered.some((e) => e.subject === 'Techno Web Client')).toBe(true);
    expect(filtered.some((e) => e.subject === 'Algèbre Linéaire')).toBe(true);
  });
});
