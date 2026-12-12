import {
  CourseEvent,
  CourseType,
  GroupInfo,
  RawCourseType,
  RawIcsEvent,
  RoomInfo,
} from '../types';
import {
  parseAdeUpdatedDateToUtc,
  parseIcsTimestampToParis,
  parseOptionalIcsUtc,
} from './timezone';

/**
 * Software/environment tools mentioned in ADE DESCRIPTION lines.
 * Note: Single letter 'c' is intentionally excluded because 'A', 'B', 'C', 'D'
 * are student group identifiers in UCA IUT/Polytech feeds (ADE uses 'Langage C' for C).
 */
const KNOWN_TOOLS = new Set([
  'python',
  'windows',
  'linux',
  'macos',
  'matlab',
  'java',
  'langage c',
  'c++',
  'r',
  'rstudio',
  'vscode',
  'eclipse',
  'docker',
  'git',
  'visio',
  'teams',
  'zoom',
  'moodle',
  'ordinateur',
  'pc',
  'libre office',
  'libreoffice',
  'microsoft office',
  'cplex optimization studio',
  'gambit',
  'kinovea',
  'orcad® pcb designer',
  'festo',
]);

/**
 * Generic non-group status/organizational words that may appear in UPPERCASE in DESCRIPTION
 * and should remain in `notes` rather than being treated as student group acronyms.
 */
const NON_GROUP_UPPERCASE_WORDS = new Set([
  'AUTRE',
  'DIVERS',
  'REUNION',
  'RÉUNION',
  'EXAMEN',
  'EXAMENS',
  'BUREAU',
  'DIRECTION',
  'INDISPONIBLE',
  'SCRIPTEURS',
  'ENERGIE',
  'DS',
  'TOEIC',
  'CM',
  'TD',
  'TP',
]);

const TOOL_LINE_RE = /^ordinateur\b/i;

const PLACEHOLDER_TEACHER_RE =
  /^intervenant\s+(?:[àa]\s+pr[ée]ciser|ext[ée]rieur)$/i;

const NOTE_LINE_RE =
  /^(?:examen\*{1,}|examens?\s+oraux\**.*|r[ée]union\**|\*?divers\*?|pratique\s+autonome|comp[ée]titions?\s+universitaires?|salle\s+compatible\s+.*|salle\s+kn|gestion\s+de\s+site|service\s+gestion\s+p[ée]dagogique|temps\s+(?:partiel|libre)|tiers-temps|concours\s+blanc|cours\s+particulier|restos\s+du\s+coeur|les\s+amis\s+de\s+resf|afev)$/i;

const GROUP_KEYWORD_RE =
  /(?:^|[\s\-_/(])(licence|double|maths?|info(?:rmatique)?|isima|pr[ée]pa?|groupe?|gpe|gr\d*|min|maj|peip|med|phys?(?:ique)?|las|pass|mi|dl|but|dut|master|m[12]|l[123]|n[123]|s[1-6]|tp\d*[a-z]?|td\d*[a-z]?|cm|g[a-z]|option|recherche|tutorat|du|diu|crfpa|sp[ée]cialit[ée]|r[ée]servation|[ée]cole|droit|parcours|promo|enti[èe]re|agr[ée]gation|capes|cappei|concours|polytech|cavilam|portail|[ée]tudiants?|etidiants?|staps|psycho(?:logie)?|biologie|pharmaceutiques?|pharma|msant[ée]|sant[ée]|lettres|histoire|orthophonie|orthophie|formation|atelier|institut|confucius|techmed|mondes|contemporains|sauvetage|rugby|tennis|langues|allemand|espagnol|italien|portugais|russe|cin[ée]ma|chanson|ing[ée]nierie|fondamentaux|concepts|charg[ée]|num[ée]rique|universit[ée]|international)(?:$|[\s\-_/)])/i;

/**
 * Matches ADE teacher names:
 * - Starts with an UPPERCASE surname (or particle like "D AGOSTINO", "LE FLOC H", "DE LA ...")
 * - Followed by 1 to 6 name words or single-letter initials (e.g. "FOURNIER FRANCOIS A",
 *   "CHABANE M HAMED", "ANTUNES PEREIRA FREIRE VILA RE Leonor", "LARGERON Jean-baptiste").
 */
const TEACHER_LINE_RE =
  /^[A-ZÀ-ÖØ-Þ][A-ZÀ-ÖØ-Þ'-]*(?:\s+[A-ZÀ-ÖØ-Þ][A-ZÀ-ÖØ-Þ'-]*)?(?:\s+[A-Za-zÀ-ÖØ-öø-ÿ'-]{1,}){1,6}$/;

/**
 * Matches single-letter student groups ("A", "B", "C", "D"...) or short uppercase
 * formation/group acronyms ("CAVILAM", "LPESV", "PIN", "SO", "TDA", "TDB", "IA", "MDEE", "CRFPA").
 */
const UPPERCASE_GROUP_CODE_RE = /^[A-ZÀ-ÖØ-Þ]{1,14}$/;

const UPDATED_RE =
  /^\(Updated\s*:\s*(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})\)$/i;

const ROOM_TECH_SUFFIX_RE =
  /(?:[-+/](?:TC|TB|ECRAN|COMODAL|PMR|VP|SONO|VISIO|HYBRIDE))+$/i;

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function capitalizeFirst(value: string): string {
  if (!value) {
    return value;
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * Produces an accent-insensitive, case-insensitive canonical key for grouping/deduplicating formations.
 */
export function canonicalizeGroupKey(raw: string): string {
  return normalizeWhitespace(raw.replace(/Polytech\?/gi, 'Polytech'))
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Scores a group display string so nicer variants (e.g. "Prép ISIMA 2") are preferred over
 * ALL-CAPS variants (e.g. "PREP ISIMA 2") when merging duplicates.
 */
export function pickPreferredGroupLabel(a: string, b: string): string {
  const score = (s: string): number => {
    let pts = 0;
    if (/[àâäéèêëîïôöùûüç]/i.test(s)) pts += 3;
    if (/[a-z]/.test(s) && /[A-Z]/.test(s)) pts += 2;
    return pts;
  };
  return score(b) > score(a) ? b : a;
}

export function buildGroupInfo(raw: string): GroupInfo {
  const clean = normalizeWhitespace(
    raw.replace(/^Polytech\?\s*/i, 'Polytech — '),
  );
  return {
    raw: normalizeWhitespace(raw),
    canonicalKey: canonicalizeGroupKey(clean),
    label: clean,
  };
}

export interface ParsedSummary {
  type: CourseType;
  rawType: RawCourseType;
  subject: string;
  isAmenagementExamen: boolean;
}

/**
 * Extracts normalized course type, raw ADE course type, exam accommodation flag,
 * and cleaned subject title from an ADE SUMMARY string across all UCA components
 * (Sciences/ISIMA, IUT/BUT, Polytech, Droit, Lettres, Médecine/Pharmacie, STAPS).
 */
export function parseSummary(rawSummary: string): ParsedSummary {
  const clean = normalizeWhitespace(rawSummary);
  if (!clean) {
    return {
      type: 'AUTRE',
      rawType: null,
      subject: 'Cours sans titre',
      isAmenagementExamen: false,
    };
  }

  const isAmenagementExamen =
    /\b(?:AM[EÉ]NAGEMENT\s+EXAMEN|1\/3\s*(?:temps|tps)|tiers[-\s]temps)\b/i.test(
      clean,
    );
  const withoutAmenagement = normalizeWhitespace(
    clean.replace(/\bAM[EÉ]NAGEMENT\s+EXAMEN\b/gi, ''),
  );

  const stripTrailingParentheticalTag = (text: string): string =>
    normalizeWhitespace(
      text.replace(
        /\s*\((?:ISIMA|Pr[ée]p\s+ISIMA\s*\d*|[LMV]|Me|Je|Sa)\)\s*$/i,
        '',
      ),
    );

  // 1. EVT (Évaluation Terminale)
  if (/^EVT\b/i.test(withoutAmenagement)) {
    const subject = normalizeWhitespace(
      withoutAmenagement.replace(/^EVT\b[\s:-]*/i, ''),
    );
    return {
      type: 'EXAMEN',
      rawType: 'EVT',
      subject: subject || withoutAmenagement,
      isAmenagementExamen,
    };
  }

  // 2. Examen (terminal, de substitution, etc.) at start
  const examenMatch =
    /^Examen(?:\s+(de\s+substitution|terminal|partiel|final))?\b[\s:-]*(.*)$/i.exec(
      withoutAmenagement,
    );
  if (examenMatch) {
    const qualifier = examenMatch[1]
      ? normalizeWhitespace(examenMatch[1]).toLowerCase()
      : '';
    const rest = capitalizeFirst(normalizeWhitespace(examenMatch[2] ?? ''));
    let subject = rest || withoutAmenagement;
    if (qualifier.includes('substitution')) {
      subject = rest ? `${rest} — Substitution` : 'Examen de substitution';
    }
    return {
      type: 'EXAMEN',
      rawType: 'EXAMEN',
      subject,
      isAmenagementExamen,
    };
  }

  // 3. CC (Contrôle Continu) at start
  const ccMatch =
    /^(?:N\d[\s-]*)?(?:min|maj)?\s*-?\s*CC\d*\b[\s:-]*(.+)$/i.exec(
      withoutAmenagement,
    );
  if (ccMatch) {
    return {
      type: 'EXAMEN',
      rawType: 'CC',
      subject: stripTrailingParentheticalTag(
        ccMatch[1] ?? withoutAmenagement,
      ),
      isAmenagementExamen,
    };
  }

  // 4. Tutorat (at start or anywhere)
  if (/\bTutorat\b/i.test(withoutAmenagement)) {
    return {
      type: 'TUTORAT',
      rawType: 'TUTORAT',
      subject: withoutAmenagement,
      isAmenagementExamen,
    };
  }

  // 5. CM (Cours Magistral) at start
  const cmMatch =
    /^(?:N\d[\s-]*)?(?:min|maj)?\s*-?\s*CM\b[\s:-]*(.+)$/i.exec(
      withoutAmenagement,
    );
  if (cmMatch) {
    return {
      type: 'CM',
      rawType: 'CM',
      subject: stripTrailingParentheticalTag(
        cmMatch[1] ?? withoutAmenagement,
      ),
      isAmenagementExamen,
    };
  }

  // 6. Prefix TP (e.g. "N2-TPmaj3 + MIDL Système d'information (isima)", "N2-min - TPmin1 Arithmétique")
  const tpPrefixMatch =
    /^(?:N\d[\s-]*)?(?:min|maj)?\s*-?\s*TP(?:(?:min|maj)?\d*(?:\s*\+\s*[\w-]+)*)\s+(.+)$/i.exec(
      withoutAmenagement,
    );
  if (tpPrefixMatch) {
    return {
      type: 'TP',
      rawType: 'TP',
      subject: stripTrailingParentheticalTag(
        tpPrefixMatch[1] ?? withoutAmenagement,
      ),
      isAmenagementExamen,
    };
  }

  // 7. Broader UCA Exam / CC / Partiel / DS / Contrôle tokens anywhere in summary
  if (/(?:^|[\s_\-(:/])CC\d*(?:$|[\s_\-):/])/i.test(withoutAmenagement)) {
    return {
      type: 'EXAMEN',
      rawType: 'CC',
      subject: stripTrailingParentheticalTag(withoutAmenagement),
      isAmenagementExamen,
    };
  }
  if (
    /(?:^|[\s_\-(:/])(?:EXAM(?:EN)?|PARTIEL|CT\d*|DS\d*|CONTR[OÔ]LE|CTRL\d*|[ÉE]VALUATION)(?:$|[\s_\-):/])/i.test(
      withoutAmenagement,
    )
  ) {
    return {
      type: 'EXAMEN',
      rawType: 'EXAMEN',
      subject: stripTrailingParentheticalTag(withoutAmenagement),
      isAmenagementExamen,
    };
  }

  // 8. Inline TP in Sciences format (e.g. "Programmation Python TP5.N2 info+min info+MED (L)")
  const tpInlineSciencesMatch =
    /^(.+?)\s+TP\s*\d*(?:\.N\d|\s+N\d|\s+L\d|\s+info|\s+min|\s+maj).*$/i.exec(
      withoutAmenagement,
    );
  if (tpInlineSciencesMatch && tpInlineSciencesMatch[1]) {
    return {
      type: 'TP',
      rawType: 'TP',
      subject: stripTrailingParentheticalTag(tpInlineSciencesMatch[1]),
      isAmenagementExamen,
    };
  }

  // 9. Prefix TD (e.g. "N2-TDmaj2+MathInfo Logique", "N2-min - TD1 Introduction...")
  const tdPrefixMatch =
    /^(?:N\d[\s-]*)?(?:min|maj)?\s*-?\s*TD(?:(?:min|maj)?\d*(?:\s*\+\s*[\w-]+)*)\s+(.+)$/i.exec(
      withoutAmenagement,
    );
  if (tdPrefixMatch) {
    return {
      type: 'TD',
      rawType: 'TD',
      subject: stripTrailingParentheticalTag(
        tdPrefixMatch[1] ?? withoutAmenagement,
      ),
      isAmenagementExamen,
    };
  }

  // 10. Inline TD in Sciences format (e.g. "Algèbre Linéaire TD L2 INFO Prep - gA (M)")
  const tdInlineSciencesMatch =
    /^(.+?)\s+TD\s+(?:L\d|N\d|M\d|INFO|MATH).*$/i.exec(withoutAmenagement);
  if (tdInlineSciencesMatch && tdInlineSciencesMatch[1]) {
    return {
      type: 'TD',
      rawType: 'TD',
      subject: stripTrailingParentheticalTag(tdInlineSciencesMatch[1]),
      isAmenagementExamen,
    };
  }

  // 11. Broader UCA TP token (IUT/BUT, Polytech, Biologie, Lettres: "_TP", "(TP)", "TP_GrA_...", "SAE5.01-TP3-PT", "TP1b")
  if (
    /(?:^|[\s_\-(:/])TP(?:\d*[A-Za-z]?\d*)?(?:$|[\s_\-):/])/.test(
      withoutAmenagement,
    )
  ) {
    const cleaned = normalizeWhitespace(
      withoutAmenagement.replace(/\s*\(TP[^)]*\)\s*$/i, '').replace(/_TP$/i, ''),
    );
    return {
      type: 'TP',
      rawType: 'TP',
      subject: stripTrailingParentheticalTag(cleaned) || withoutAmenagement,
      isAmenagementExamen,
    };
  }

  // 12. Broader UCA TD token ("_TD", "(TD)", "TD_GrC_PPP", "SAE1.05-TDA-PT", "TD1", "TDB")
  if (
    /(?:^|[\s_\-(:/])TD(?:\d*[A-Za-z]?\d*)?(?:$|[\s_\-):/])/.test(
      withoutAmenagement,
    )
  ) {
    const cleaned = normalizeWhitespace(
      withoutAmenagement.replace(/\s*\(TD[^)]*\)\s*$/i, '').replace(/_TD$/i, ''),
    );
    return {
      type: 'TD',
      rawType: 'TD',
      subject: stripTrailingParentheticalTag(cleaned) || withoutAmenagement,
      isAmenagementExamen,
    };
  }

  // 13. Broader UCA CM token ("_CM", " CM", "(CM)", "UE 4.2 - CM ...")
  if (/(?:^|[\s_\-(:/])CM\d*(?:$|[\s_\-):/])/i.test(withoutAmenagement)) {
    const cleaned = normalizeWhitespace(
      withoutAmenagement
        .replace(/\s*\(CM[^)]*\)\s*$/i, '')
        .replace(/[_\s]+CM$/i, ''),
    );
    return {
      type: 'CM',
      rawType: 'CM',
      subject: stripTrailingParentheticalTag(cleaned) || withoutAmenagement,
      isAmenagementExamen,
    };
  }

  // 14. Other courses (strip leading level prefix like "N2-Anglais" -> "Anglais")
  const cleanedOther = normalizeWhitespace(
    withoutAmenagement.replace(/^N\d\s*-\s*/i, ''),
  );
  return {
    type: 'AUTRE',
    rawType: null,
    subject: stripTrailingParentheticalTag(cleanedOther) || withoutAmenagement,
    isAmenagementExamen,
  };
}

function detectBuilding(roomBase: string): string | null {
  const upper = roomBase.toUpperCase();
  if (upper.startsWith('IS_') || upper.startsWith('IS ')) return 'ISIMA';
  if (upper.startsWith('PME')) return 'PME';
  if (upper.startsWith('SCI')) return 'SCI';
  if (upper.startsWith('ST_SC') || upper.startsWith('ST SC')) return 'ST SC AP';
  if (upper.startsWith('ST_PHY') || upper.startsWith('ST_P ')) return 'Physique';
  if (upper.startsWith('UFRBIO')) return 'Biologie';
  if (upper.startsWith('LARDY')) return 'Vichy — Lardy';
  if (upper.includes(' JD ') || upper.endsWith(' JD')) return 'Jaude / Carnot';
  if (/^G\s+AMPHI\b/i.test(roomBase)) return 'Bâtiment G';
  return null;
}

function cleanRoomDisplayName(base: string): string {
  // Handle "IS_E005_Amphi Garcia" -> "IS E005 — Amphi Garcia"
  const isimaAmphiMatch = /^IS_([A-Z]\d+)_(.+)$/i.exec(base);
  if (isimaAmphiMatch) {
    return `IS ${isimaAmphiMatch[1]} — ${normalizeWhitespace(
      isimaAmphiMatch[2]!.replace(/_/g, ' '),
    )}`;
  }

  let formatted = base
    .replace(/sous_sol/gi, 'sous-sol')
    .replace(/_/g, ' ');
  formatted = normalizeWhitespace(formatted);
  formatted = formatted.replace(/\bAMPHI\b/g, 'Amphi');
  return formatted;
}

/**
 * Parses an ADE LOCATION string (possibly containing multiple comma-separated rooms
 * and technical suffixes such as "-TC", "+TB/ECRAN/COMODAL", "-TC/COMODAL-PMR").
 */
export function parseLocations(rawLocation: string): RoomInfo[] {
  if (!rawLocation || rawLocation.trim().length === 0) {
    return [];
  }

  const tokens = rawLocation
    .split(',')
    .map((part) => normalizeWhitespace(part))
    .filter((part) => part.length > 0);

  return tokens.map((token) => {
    if (/^\.?salle\s+[àa]\s+pr[ée]ciser$/i.test(token)) {
      return {
        raw: token,
        name: 'Salle à préciser',
        building: null,
        features: [],
        isPending: true,
      };
    }

    let base = token;
    const features: string[] = [];

    const suffixMatch = ROOM_TECH_SUFFIX_RE.exec(token);
    if (suffixMatch) {
      base = token.slice(0, suffixMatch.index).trim();
      const rawFeatures = suffixMatch[0]
        .split(/[-+/]/)
        .map((f) => f.trim().toUpperCase())
        .filter((f) => f.length > 0);
      for (const feat of rawFeatures) {
        if (!features.includes(feat)) {
          features.push(feat);
        }
      }
    }

    const building = detectBuilding(base);
    const name = cleanRoomDisplayName(base);

    return {
      raw: token,
      name,
      building,
      features,
      isPending: false,
    };
  });
}

export interface ParsedDescription {
  groups: GroupInfo[];
  teachers: string[];
  tools: string[];
  notes: string[];
  updatedAtLabel: string | null;
  updatedAtUtc: string | null;
}

function addGroupDeduplicated(
  groupsByKey: Map<string, GroupInfo>,
  rawLine: string,
): void {
  const info = buildGroupInfo(rawLine);
  const existing = groupsByKey.get(info.canonicalKey);
  if (existing) {
    existing.label = pickPreferredGroupLabel(existing.label, info.label);
  } else {
    groupsByKey.set(info.canonicalKey, info);
  }
}

/**
 * Classifies lines inside an ADE DESCRIPTION field into:
 * - formations / student groups (deduplicated by canonicalKey)
 * - teachers
 * - tools / software resources (e.g. Python, Windows, R, MatLab, Langage C)
 * - organizational notes
 * - last update timestamp "(Updated :dd/MM/yyyy HH:mm)"
 */
export function parseDescription(rawDescription: string): ParsedDescription {
  const lines = rawDescription
    .split('\n')
    .map((line) => normalizeWhitespace(line))
    .filter((line) => line.length > 0);

  const groupsByKey = new Map<string, GroupInfo>();
  const teachers: string[] = [];
  const tools: string[] = [];
  const notes: string[] = [];
  let updatedAtLabel: string | null = null;
  let updatedAtUtc: string | null = null;

  for (const line of lines) {
    // 0. Ignore pure punctuation artifacts (e.g. ".") or raw ADE internal numeric IDs (e.g. "1789127040299")
    if (/^[.\-_/\\]+$/.test(line) || /^\d{8,}$/.test(line)) {
      continue;
    }

    // 1. "(Updated :dd/MM/yyyy HH:mm)"
    const updatedMatch = UPDATED_RE.exec(line);
    if (updatedMatch) {
      const dd = Number.parseInt(updatedMatch[1]!, 10);
      const mm = Number.parseInt(updatedMatch[2]!, 10);
      const yyyy = Number.parseInt(updatedMatch[3]!, 10);
      const hh = Number.parseInt(updatedMatch[4]!, 10);
      const min = Number.parseInt(updatedMatch[5]!, 10);
      updatedAtLabel = `${updatedMatch[1]}/${updatedMatch[2]}/${updatedMatch[3]} ${updatedMatch[4]}:${updatedMatch[5]}`;
      updatedAtUtc = parseAdeUpdatedDateToUtc(dd, mm, yyyy, hh, min);
      continue;
    }

    // 2. Known tools / software / hardware mentions
    if (KNOWN_TOOLS.has(line.toLowerCase()) || TOOL_LINE_RE.test(line)) {
      if (!tools.includes(line)) {
        tools.push(line);
      }
      continue;
    }

    // 2b. Generic non-group uppercase words ("CM", "TD", "TP", "AUTRE", "DS", etc.)
    if (NON_GROUP_UPPERCASE_WORDS.has(line.toUpperCase())) {
      notes.push(line);
      continue;
    }

    // 3. Explicit teacher placeholders ("Intervenant à préciser", "Intervenant extérieur")
    if (PLACEHOLDER_TEACHER_RE.test(line)) {
      if (/ext[ée]rieur/i.test(line) && !teachers.includes(line)) {
        teachers.push(line);
      }
      continue;
    }

    // 4. Known organizational/status notes ("Examen*", "Pratique autonome", "Réunion", etc.)
    if (NOTE_LINE_RE.test(line)) {
      notes.push(line);
      continue;
    }

    // 5. Formation / group heuristics (digits, group punctuation, underscores, or UCA academic keywords)
    const hasDigits = /\d/.test(line);
    const hasGroupPunctuation = /[()+/.?_]/.test(line);
    const hasGroupKeyword = GROUP_KEYWORD_RE.test(line);

    if (hasDigits || hasGroupPunctuation || hasGroupKeyword) {
      addGroupDeduplicated(groupsByKey, line);
      continue;
    }

    // 6. Single-word uppercase group codes / acronyms ("A", "B", "C", "CAVILAM", "PIN", "SO", "TDA", "LPESV")
    if (UPPERCASE_GROUP_CODE_RE.test(line)) {
      if (NON_GROUP_UPPERCASE_WORDS.has(line.toUpperCase())) {
        notes.push(line);
      } else {
        addGroupDeduplicated(groupsByKey, line);
      }
      continue;
    }

    // 7. Code-like hyphenated uppercase group codes ("MLT-AS", "SO_TD-TPA", "DS-Enviro")
    if (/^[A-Z0-9]{2,}-[A-Za-z0-9-]+$/.test(line)) {
      addGroupDeduplicated(groupsByKey, line);
      continue;
    }

    // 8. Teacher heuristics: UPPERCASE surname + 1..6 name words/initials
    if (TEACHER_LINE_RE.test(line)) {
      if (!teachers.includes(line)) {
        teachers.push(line);
      }
      continue;
    }

    // 9. Fallback: preserve as note
    notes.push(line);
  }

  return {
    groups: Array.from(groupsByKey.values()),
    teachers,
    tools,
    notes,
    updatedAtLabel,
    updatedAtUtc,
  };
}

/**
 * Normalizes a single RawIcsEvent into a domain CourseEvent.
 */
export function normalizeRawEvent(raw: RawIcsEvent): CourseEvent {
  const start = parseIcsTimestampToParis(raw.dtStart);
  const end = parseIcsTimestampToParis(raw.dtEnd);

  const durationMinutes = Math.max(
    0,
    Math.round(
      (Date.parse(end.isoUtc) - Date.parse(start.isoUtc)) / 60_000,
    ),
  );

  const summaryInfo = parseSummary(raw.summary);
  const rooms = parseLocations(raw.location);
  const descInfo = parseDescription(raw.description);
  const lastModifiedUtc = parseOptionalIcsUtc(raw.lastModified);
  const dtStampUtc = parseOptionalIcsUtc(raw.dtStamp);

  return {
    uid: raw.uid,
    sequence: raw.sequence,
    dtStampUtc,
    lastModifiedUtc,
    updatedAtLabel: descInfo.updatedAtLabel,
    updatedAtUtc: descInfo.updatedAtUtc ?? lastModifiedUtc,
    start,
    end,
    durationMinutes,
    type: summaryInfo.type,
    rawType: summaryInfo.rawType,
    isAmenagementExamen: summaryInfo.isAmenagementExamen,
    subject: summaryInfo.subject,
    rawSummary: raw.summary,
    rooms,
    rawLocation: raw.location,
    groups: descInfo.groups,
    teachers: descInfo.teachers,
    tools: descInfo.tools,
    notes: descInfo.notes,
    rawDescription: raw.description,
  };
}
