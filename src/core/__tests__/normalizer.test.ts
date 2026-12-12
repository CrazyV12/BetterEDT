import { describe, expect, it } from 'vitest';
import { parseAdeCalendar } from '../ics';

const UCA_SAMPLE_ICS = [
  'BEGIN:VCALENDAR',
  'PRODID:-//ADE/version 6.0',
  'VERSION:2.0',
  'BEGIN:VEVENT',
  'DTSTAMP:20261211T181247Z',
  'DTSTART:20261215T064500Z',
  'DTEND:20261215T081500Z',
  'SUMMARY:Algèbre Linéaire TD L2 INFO  Prep - gA (M)',
  'LOCATION:PME-B.0.08-TC',
  'DESCRIPTION:\\n\\nPrép ISIMA 2\\nL2 gA\\nLECOUTRE CESAR\\n\\n(Updated :15/07/20',
  ' 26 16:12)',
  'UID:uid-algebre-td',
  'LAST-MODIFIED:20260715T141200Z',
  'SEQUENCE:2142385552',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTAMP:20261211T181247Z',
  'DTSTART:20270111T084500Z',
  'DTEND:20270111T111500Z',
  'SUMMARY:EVT Algèbre Linéaire',
  'LOCATION:ST_SC AP_ AMPHI 7-TC/COMODAL-PMR\\,ST_SC AP_ AMPHI 8-TC/COMODAL-P',
  ' MR\\,ST_SC AP_ AMPHI 9-TC/COMODAL-PMR',
  'DESCRIPTION:\\n\\nL2 gA\\nPrép ISIMA 2\\nTAILLEFER RACHEL\\nCHABERT JEROME\\n\\n',
  ' (Updated :08/12/2026 17:24)',
  'UID:uid-evt-multi-rooms',
  'LAST-MODIFIED:20261208T162400Z',
  'SEQUENCE:2142595924',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTAMP:20261211T181247Z',
  'DTSTART:20270112T083000Z',
  'DTEND:20270112T090000Z',
  'SUMMARY:EVT Arithmétique et  Cryptographie AMENAGEMENT EXAMEN',
  'LOCATION:',
  'DESCRIPTION:\\n\\nL2 DOUBLE LICENCE MATHS INFO\\nL2 gB\\n\\n(Updated :23/11/2026',
  '  12:06)',
  'UID:uid-amenagement',
  'LAST-MODIFIED:20261123T110600Z',
  'SEQUENCE:2142574006',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTAMP:20261211T181247Z',
  'DTSTART:20270111T091500Z',
  'DTEND:20270111T104500Z',
  'SUMMARY:min -CC Introduction à la programmation fonctionnelle',
  'LOCATION:ST_SC AP_ AMPHI 6-TC/COMODAL-PMR',
  'DESCRIPTION:\\n\\nL2 gB\\nMI DOUBLE LICENCE\\nDANIEL YVES JEAN\\nGUITTON ALEX',
  ' ANDRE\\n\\n(Updated :08/12/2026 17:24)',
  'UID:uid-cc-mi-double',
  'LAST-MODIFIED:20261208T162400Z',
  'SEQUENCE:2142595924',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTAMP:20261211T181247Z',
  'DTSTART:20261214T064500Z',
  'DTEND:20261214T081500Z',
  'SUMMARY:Programmation Python TP5.N2 info+min info+MED (L)',
  'LOCATION:SCI_002\\,.salle à préciser',
  'DESCRIPTION:\\n\\nL2 gA\\nVECIL FRANCESCO\\nPython\\n\\n(Updated :22/09/2026 10:',
  ' 38)',
  'UID:uid-tp-python',
  'LAST-MODIFIED:20260922T083800Z',
  'SEQUENCE:2142484578',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTAMP:20261211T181247Z',
  'DTSTART:20270126T123000Z',
  'DTEND:20270126T154500Z',
  'SUMMARY:Modéliser\\, Résoudre\\, Programmer',
  'LOCATION:IS_B011',
  'DESCRIPTION:\\n\\nPREP ISIMA 2\\nPrép ISIMA 2\\nLAFOREST CHRISTIAN\\n\\n(Update',
  ' d :12/11/2026 12:07)',
  'UID:uid-dedup-group',
  'LAST-MODIFIED:20261112T110700Z',
  'SEQUENCE:2142558167',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTAMP:20261211T181247Z',
  'DTSTART:20261215T070000Z',
  'DTEND:20261215T090000Z',
  'SUMMARY:SAE5.01-TP3-PT',
  'LOCATION:B4\\,B1bis',
  'DESCRIPTION:\\n\\n3ATP3\\nIntervenant à préciser\\n\\n(Updated :24/09/2026 13:33)',
  'UID:uid-iut-sae',
  'LAST-MODIFIED:20260924T113300Z',
  'SEQUENCE:2142487633',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTAMP:20261211T181247Z',
  'DTSTART:20261216T080000Z',
  'DTEND:20261216T100000Z',
  'SUMMARY:EXAMEN Langage C GROUPE 1',
  'LOCATION:IS_E005_Amphi Garcia',
  'DESCRIPTION:\\n\\nPIN\\nA\\nB\\nC\\nD\\nD AGOSTINO LAURE\\nLE FLOC H SEBASTIEN\\n',
  ' RStudio\\nR\\n1789127040299\\n.\\n\\n(Updated :07/12/2026 10:00)',
  'UID:uid-edge-cases',
  'LAST-MODIFIED:20261207T090000Z',
  'SEQUENCE:10',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

describe('ADE normalizer (SUMMARY, LOCATION, DESCRIPTION)', () => {
  const calendar = parseAdeCalendar(UCA_SAMPLE_ICS);

  it('extracts TD inline format, room suffix -TC, Europe/Paris time, group, and teacher', () => {
    const ev = calendar.events.find((e) => e.uid === 'uid-algebre-td');
    expect(ev?.type).toBe('TD');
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
    expect(ev?.updatedAtUtc).toBe(ev?.lastModifiedUtc);
  });

  it('extracts multiple rooms with escaped commas and /COMODAL-PMR suffixes', () => {
    const ev = calendar.events.find((e) => e.uid === 'uid-evt-multi-rooms');
    expect(ev?.type).toBe('EXAMEN');
    expect(ev?.rawType).toBe('EVT');
    expect(ev?.rooms.map((r) => r.name)).toEqual([
      'ST SC AP Amphi 7',
      'ST SC AP Amphi 8',
      'ST SC AP Amphi 9',
    ]);
    expect(ev?.rooms[0]?.features).toEqual(['TC', 'COMODAL', 'PMR']);
    expect(ev?.teachers).toEqual(['TAILLEFER RACHEL', 'CHABERT JEROME']);
  });

  it('handles AMENAGEMENT EXAMEN and CC without misclassifying MI DOUBLE LICENCE as a teacher', () => {
    const am = calendar.events.find((e) => e.uid === 'uid-amenagement');
    expect(am?.isAmenagementExamen).toBe(true);
    expect(am?.subject).toBe('Arithmétique et Cryptographie');
    expect(am?.rooms).toEqual([]);

    const cc = calendar.events.find((e) => e.uid === 'uid-cc-mi-double');
    expect(cc?.type).toBe('EXAMEN');
    expect(cc?.rawType).toBe('CC');
    expect(cc?.groups.map((g) => g.label)).toContain('MI DOUBLE LICENCE');
    expect(cc?.teachers).toEqual(['DANIEL YVES JEAN', 'GUITTON ALEXANDRE']);
  });

  it('separates tools, pending rooms, and deduplicates Prép/PREP ISIMA 2', () => {
    const tp = calendar.events.find((e) => e.uid === 'uid-tp-python');
    expect(tp?.type).toBe('TP');
    expect(tp?.subject).toBe('Programmation Python');
    expect(tp?.tools).toEqual(['Python']);
    expect(tp?.rooms[0]?.name).toBe('SCI 002');
    expect(tp?.rooms[1]?.isPending).toBe(true);

    const dedup = calendar.events.find((e) => e.uid === 'uid-dedup-group');
    expect(dedup?.subject).toBe('Modéliser, Résoudre, Programmer');
    expect(dedup?.groups).toHaveLength(1);
    expect(dedup?.groups[0]?.label).toBe('Prép ISIMA 2');
  });

  it('handles IUT SAE, single-letter groups (A..D), spaced teacher particles, and filters numeric artifacts', () => {
    const sae = calendar.events.find((e) => e.uid === 'uid-iut-sae');
    expect(sae?.type).toBe('TP');
    expect(sae?.teachers).toEqual([]);
    expect(sae?.rooms.map((r) => r.name)).toEqual(['B4', 'B1bis']);

    const edge = calendar.events.find((e) => e.uid === 'uid-edge-cases');
    expect(edge?.type).toBe('EXAMEN');
    expect(edge?.groups.map((g) => g.label)).toEqual(['PIN', 'A', 'B', 'C', 'D']);
    expect(edge?.teachers).toEqual([
      'D AGOSTINO LAURE',
      'LE FLOC H SEBASTIEN',
    ]);
    expect(edge?.tools).toEqual(['RStudio', 'R']);
    expect(edge?.rooms[0]?.name).toBe('IS E005 — Amphi Garcia');
  });
});
