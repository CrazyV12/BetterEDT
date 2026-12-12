import { CourseEvent } from '../types';
import { GroupOption } from '../sync/filterEngine';

export interface GroupSubfolder {
  id: string;
  label: string;
  groups: GroupOption[];
  totalEvents: number;
}

export interface GroupFolder {
  id: string;
  label: string;
  icon: string;
  subfolders: GroupSubfolder[];
  groupCount: number;
  totalEvents: number;
}

interface ClassificationTarget {
  folderId: string;
  folderLabel: string;
  folderIcon: string;
  subfolderId: string;
  subfolderLabel: string;
}

const FOLDER_ORDER: string[] = [
  'licence',
  'master',
  'ingenieurs',
  'iut_but',
  'sante',
  'droit_eco',
  'international',
  'examens',
  'autres',
];

/**
 * Classifies a UCA formation/group label into a 2-level Folder -> Subfolder taxonomy.
 * Returns null when the label is an ambiguous leaf code (e.g. "A", "G08", "1B1", "2TDA")
 * so the second pass can infer context from its events (SUMMARY / LOCATION / co-occurring groups).
 */
function classifyByLabel(
  canonical: string,
): ClassificationTarget | null {
  // 1. Exam cohorts & accommodations explicitly prefixed
  if (/^1\/3\s*temps\b/.test(canonical) || /\btiers[-\s]temps\b/.test(canonical)) {
    return {
      folderId: 'examens',
      folderLabel: 'Examens & Aménagements',
      folderIcon: 'document-text-outline',
      subfolderId: 'exam_tiers_temps',
      subfolderLabel: 'Aménagements (1/3 temps)',
    };
  }
  if (/^examen\b/.test(canonical)) {
    return {
      folderId: 'examens',
      folderLabel: 'Examens & Aménagements',
      folderIcon: 'document-text-outline',
      subfolderId: 'exam_cohortes',
      subfolderLabel: 'Cohortes d’examens',
    };
  }

  // 2. Écoles d'ingénieurs (ISIMA, Polytech, PeiP)
  if (/\b(?:isima|isi[123]|prep\s*isima)\b/.test(canonical)) {
    return {
      folderId: 'ingenieurs',
      folderLabel: 'Écoles d’ingénieurs',
      folderIcon: 'hardware-chip-outline',
      subfolderId: 'ing_isima',
      subfolderLabel: 'ISIMA & Prép ISIMA',
    };
  }
  if (/\b(?:polytech|peip|pin)\b/.test(canonical)) {
    return {
      folderId: 'ingenieurs',
      folderLabel: 'Écoles d’ingénieurs',
      folderIcon: 'hardware-chip-outline',
      subfolderId: 'ing_polytech',
      subfolderLabel: 'Polytech & PeiP',
    };
  }

  // 3. Santé & Paramédical
  if (/\b(?:pass|las)\b/.test(canonical)) {
    return {
      folderId: 'sante',
      folderLabel: 'Santé & Paramédical',
      folderIcon: 'medkit-outline',
      subfolderId: 'sante_pass_las',
      subfolderLabel: 'PASS & LAS',
    };
  }
  if (/\b(?:dfgsm|dfasm|fasma|medecine|p2|d1|d2|d3|d4|internat)\b/.test(canonical)) {
    return {
      folderId: 'sante',
      folderLabel: 'Santé & Paramédical',
      folderIcon: 'medkit-outline',
      subfolderId: 'sante_medecine',
      subfolderLabel: 'Médecine (DFGSM / DFASM)',
    };
  }
  if (/\b(?:orthoph|ergo|kine|maieutique|sage|ifsi|ifso|techmed)\b/.test(canonical)) {
    return {
      folderId: 'sante',
      folderLabel: 'Santé & Paramédical',
      folderIcon: 'medkit-outline',
      subfolderId: 'sante_paramed',
      subfolderLabel: 'Orthophonie, Ergo & Paramédical',
    };
  }
  if (/\b(?:pharma|pharmaceutique|msante)\b/.test(canonical)) {
    return {
      folderId: 'sante',
      folderLabel: 'Santé & Paramédical',
      folderIcon: 'medkit-outline',
      subfolderId: 'sante_pharma',
      subfolderLabel: 'Pharmacie & Master Santé',
    };
  }

  // 4. Master (M1 / M2)
  if (/(?:^|[\s\-_/(])(?:m1|master\s*1)(?:$|[\s\-_/)a-z])/.test(canonical)) {
    return {
      folderId: 'master',
      folderLabel: 'Masters',
      folderIcon: 'ribbon-outline',
      subfolderId: 'master_m1',
      subfolderLabel: 'Master 1 (M1)',
    };
  }
  if (/(?:^|[\s\-_/(])(?:m2|master\s*2)(?:$|[\s\-_/)a-z])/.test(canonical)) {
    return {
      folderId: 'master',
      folderLabel: 'Masters',
      folderIcon: 'ribbon-outline',
      subfolderId: 'master_m2',
      subfolderLabel: 'Master 2 (M2)',
    };
  }
  if (/\bmaster\b/.test(canonical)) {
    return {
      folderId: 'master',
      folderLabel: 'Masters',
      folderIcon: 'ribbon-outline',
      subfolderId: 'master_autres',
      subfolderLabel: 'Autres Masters',
    };
  }

  // 5. IUT & BUT (explicit departments)
  if (/\bmmi[123]?\b/.test(canonical)) {
    return {
      folderId: 'iut_but',
      folderLabel: 'IUT & BUT',
      folderIcon: 'construct-outline',
      subfolderId: 'iut_mmi',
      subfolderLabel: 'MMI (Multimédia & Internet)',
    };
  }
  if (/\bmlt[123]?\b/.test(canonical)) {
    return {
      folderId: 'iut_but',
      folderLabel: 'IUT & BUT',
      folderIcon: 'construct-outline',
      subfolderId: 'iut_mlt',
      subfolderLabel: 'MLT (Logistique & Transport)',
    };
  }
  if (/\b(?:but[123]?|dut|iut|mt2e|gea|gc2f|gema|gim|rt|bmb|tc|sd|gb|mp|cs|info\s*iut|3mi|isp|mae)\b/.test(canonical)) {
    return {
      folderId: 'iut_but',
      folderLabel: 'IUT & BUT',
      folderIcon: 'construct-outline',
      subfolderId: 'iut_but_autres',
      subfolderLabel: 'BUT / IUT (Autres départements)',
    };
  }

  // 6. Licence (L1 / L2 / L3 / N1 / N2 / N3 / LP / LEA)
  if (/(?:^|[\s\-_/(])(?:l1|licence\s*1|n1)(?:$|[\s\-_/)])/.test(canonical)) {
    return {
      folderId: 'licence',
      folderLabel: 'Licences',
      folderIcon: 'school-outline',
      subfolderId: 'lic_1',
      subfolderLabel: 'Licence 1 (L1 / N1)',
    };
  }
  if (/(?:^|[\s\-_/(])(?:l2|licence\s*2|n2)(?:$|[\s\-_/)])/.test(canonical)) {
    return {
      folderId: 'licence',
      folderLabel: 'Licences',
      folderIcon: 'school-outline',
      subfolderId: 'lic_2',
      subfolderLabel: 'Licence 2 (L2 / N2)',
    };
  }
  if (/(?:^|[\s\-_/(])(?:l3|licence\s*3|n3)(?:$|[\s\-_/)])/.test(canonical)) {
    return {
      folderId: 'licence',
      folderLabel: 'Licences',
      folderIcon: 'school-outline',
      subfolderId: 'lic_3',
      subfolderLabel: 'Licence 3 (L3 / N3)',
    };
  }
  if (/\b(?:lp|lpesv|lpcae|licence\s*pro)\b/.test(canonical)) {
    return {
      folderId: 'licence',
      folderLabel: 'Licences',
      folderIcon: 'school-outline',
      subfolderId: 'lic_pro',
      subfolderLabel: 'Licences Professionnelles',
    };
  }
  if (/\b(?:lea|llcer|lettres|histoire|psycho|staps|l3es|bcp|bgs|bope|spi|mi\s+double\s+licence|double\s+licence|licence)\b/.test(canonical)) {
    return {
      folderId: 'licence',
      folderLabel: 'Licences',
      folderIcon: 'school-outline',
      subfolderId: 'lic_filieres',
      subfolderLabel: 'Licences (Par filière / Portail)',
    };
  }

  // 7. Droit, Économie, DU, Concours
  if (/\b(?:crfpa|capes|cappei|agregation|prepa\s*concours|prepa)\b/.test(canonical)) {
    return {
      folderId: 'droit_eco',
      folderLabel: 'Droit, Éco & Concours',
      folderIcon: 'briefcase-outline',
      subfolderId: 'droit_concours',
      subfolderLabel: 'CRFPA & Prépas Concours',
    };
  }
  if (/(?:^|[\s\-_/(])(?:du|diu|dulfs)(?:$|[\s\-_/)])/.test(canonical)) {
    return {
      folderId: 'droit_eco',
      folderLabel: 'Droit, Éco & Concours',
      folderIcon: 'briefcase-outline',
      subfolderId: 'droit_du',
      subfolderLabel: 'DU & DIU',
    };
  }
  if (/\b(?:droit|eco|economie|gestion|aes|iae|finance|comptabilite)\b/.test(canonical)) {
    return {
      folderId: 'droit_eco',
      folderLabel: 'Droit, Éco & Concours',
      folderIcon: 'briefcase-outline',
      subfolderId: 'droit_general',
      subfolderLabel: 'Droit, Économie & Gestion',
    };
  }

  // 8. International & Langues transversales
  if (/\b(?:cavilam|incoming|mobilite|confucius|erasmus)\b/.test(canonical)) {
    return {
      folderId: 'international',
      folderLabel: 'International & Langues',
      folderIcon: 'globe-outline',
      subfolderId: 'intl_cavilam',
      subfolderLabel: 'CAVILAM & Mobilité internationale',
    };
  }

  return null;
}

/**
 * Infers a folder for ambiguous leaf group codes (e.g. "A", "G08", "2TDA", "1B1")
 * by inspecting the events they belong to (SUMMARY SAE/R1.xx patterns, building codes,
 * or co-occurring clearly labeled groups).
 */
function inferFromEventsContext(
  group: GroupOption,
  eventIndices: number[],
  events: CourseEvent[],
  labelTargets: Map<string, ClassificationTarget>,
): ClassificationTarget {
  let iutVotes = 0;
  let isimaVotes = 0;
  let lardyVotes = 0;
  const coTargetVotes = new Map<string, { target: ClassificationTarget; count: number }>();

  const sampleLimit = Math.min(eventIndices.length, 25);
  for (let i = 0; i < sampleLimit; i += 1) {
    const ev = events[eventIndices[i]!]!;
    if (/\b(?:SAE\s*\d|R\d\.\d\d)\b/i.test(ev.rawSummary)) {
      iutVotes += 1;
    }
    for (const r of ev.rooms) {
      if (r.building === 'ISIMA') isimaVotes += 1;
      if (r.building === 'Vichy — Lardy') lardyVotes += 1;
    }
    for (const other of ev.groups) {
      if (other.canonicalKey === group.canonicalKey) continue;
      const t = labelTargets.get(other.canonicalKey);
      if (t && t.folderId !== 'examens') {
        const key = `${t.folderId}::${t.subfolderId}`;
        const cur = coTargetVotes.get(key);
        if (cur) cur.count += 1;
        else coTargetVotes.set(key, { target: t, count: 1 });
      }
    }
  }

  // Majority co-occurrence with an explicit formation (e.g. "A/B/C/D" co-occurring with "PIN" -> Polytech)
  let bestCo: { target: ClassificationTarget; count: number } | null = null;
  for (const entry of coTargetVotes.values()) {
    if (!bestCo || entry.count > bestCo.count) {
      bestCo = entry;
    }
  }
  if (bestCo && bestCo.count >= Math.max(2, sampleLimit * 0.5)) {
    return bestCo.target;
  }

  if (iutVotes >= Math.max(1, sampleLimit * 0.4)) {
    return {
      folderId: 'iut_but',
      folderLabel: 'IUT & BUT',
      folderIcon: 'construct-outline',
      subfolderId: 'iut_groupes_feuilles',
      subfolderLabel: 'Groupes BUT / IUT (TD / TP)',
    };
  }
  if (isimaVotes >= Math.max(2, sampleLimit * 0.6)) {
    return {
      folderId: 'ingenieurs',
      folderLabel: 'Écoles d’ingénieurs',
      folderIcon: 'hardware-chip-outline',
      subfolderId: 'ing_isima',
      subfolderLabel: 'ISIMA & Prép ISIMA',
    };
  }
  if (lardyVotes >= Math.max(1, sampleLimit * 0.5)) {
    return {
      folderId: 'iut_but',
      folderLabel: 'IUT & BUT',
      folderIcon: 'construct-outline',
      subfolderId: 'iut_lardy',
      subfolderLabel: 'Pôle Lardy (Vichy)',
    };
  }

  // Fallback: cleanly grouped generic leaf nodes from flat ADE export
  const c = group.canonicalKey;
  if (/^(?:td|tp|cm|s[1-6])\b/.test(c)) {
    return {
      folderId: 'autres',
      folderLabel: 'Autres groupes ADE',
      folderIcon: 'folder-outline',
      subfolderId: 'autres_td_tp',
      subfolderLabel: 'Groupes TD / TP / Semestres',
    };
  }
  if (/^(?:g\d|gr|groupe|gpe|[a-z]$|\d)/.test(c)) {
    return {
      folderId: 'autres',
      folderLabel: 'Autres groupes ADE',
      folderIcon: 'folder-outline',
      subfolderId: 'autres_codes',
      subfolderLabel: 'Codes groupes génériques (G01, A, 1B1…)',
    };
  }
  return {
    folderId: 'autres',
    folderLabel: 'Autres groupes ADE',
    folderIcon: 'folder-outline',
    subfolderId: 'autres_divers',
    subfolderLabel: 'Formations & options diverses',
  };
}

/**
 * Builds the 2-level Folder -> Subfolder -> Groups tree once at index construction time.
 */
export function buildGroupHierarchy(
  groupOptions: GroupOption[],
  eventsByGroupKey: Map<string, number[]>,
  events: CourseEvent[],
): GroupFolder[] {
  // Pass 1: explicit label classification
  const labelTargets = new Map<string, ClassificationTarget>();
  for (const g of groupOptions) {
    const target = classifyByLabel(g.canonicalKey);
    if (target) {
      labelTargets.set(g.canonicalKey, target);
    }
  }

  // Pass 2: assign every group (explicit or inferred from event context) into folder buckets
  const folderMap = new Map<
    string,
    {
      id: string;
      label: string;
      icon: string;
      subfolders: Map<string, GroupSubfolder>;
    }
  >();

  for (const g of groupOptions) {
    const target =
      labelTargets.get(g.canonicalKey) ??
      inferFromEventsContext(
        g,
        eventsByGroupKey.get(g.canonicalKey) ?? [],
        events,
        labelTargets,
      );

    let folder = folderMap.get(target.folderId);
    if (!folder) {
      folder = {
        id: target.folderId,
        label: target.folderLabel,
        icon: target.folderIcon,
        subfolders: new Map(),
      };
      folderMap.set(target.folderId, folder);
    }

    let sub = folder.subfolders.get(target.subfolderId);
    if (!sub) {
      sub = {
        id: target.subfolderId,
        label: target.subfolderLabel,
        groups: [],
        totalEvents: 0,
      };
      folder.subfolders.set(target.subfolderId, sub);
    }

    sub.groups.push(g);
    sub.totalEvents += g.eventCount;
  }

  const folders: GroupFolder[] = [];
  for (const folder of folderMap.values()) {
    const subfolders = Array.from(folder.subfolders.values()).sort((a, b) =>
      a.label.localeCompare(b.label, 'fr', { numeric: true }),
    );
    let groupCount = 0;
    let totalEvents = 0;
    for (const sub of subfolders) {
      sub.groups.sort((a, b) =>
        a.label.localeCompare(b.label, 'fr', {
          numeric: true,
          sensitivity: 'base',
        }),
      );
      groupCount += sub.groups.length;
      totalEvents += sub.totalEvents;
    }

    folders.push({
      id: folder.id,
      label: folder.label,
      icon: folder.icon,
      subfolders,
      groupCount,
      totalEvents,
    });
  }

  folders.sort((a, b) => {
    const ia = FOLDER_ORDER.indexOf(a.id);
    const ib = FOLDER_ORDER.indexOf(b.id);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  });

  return folders;
}
