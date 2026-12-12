import { queryEventsByGroups, ScheduleIndex } from '../index/scheduleIndex';
import {
  CourseEvent,
  EventFieldChange,
  ModifiedEventEntry,
  ScheduleDiff,
} from '../types';

function formatEventTimeWindow(event: CourseEvent): string {
  return `${event.start.dateKey} ${event.start.timeLabel}–${event.end.timeLabel}`;
}

function formatRooms(event: CourseEvent): string {
  if (event.rooms.length === 0) {
    return 'Salle non définie';
  }
  return event.rooms.map((r) => r.name).join(', ');
}

function formatList(items: string[], emptyLabel: string): string {
  if (items.length === 0) {
    return emptyLabel;
  }
  return [...items].sort((a, b) => a.localeCompare(b, 'fr')).join(', ');
}

/**
 * Compares two versions of the same CourseEvent (same UID) and lists concrete user-facing changes.
 */
export function detectEventChanges(
  previous: CourseEvent,
  current: CourseEvent,
): EventFieldChange[] {
  const changes: EventFieldChange[] = [];

  if (
    previous.start.isoUtc !== current.start.isoUtc ||
    previous.end.isoUtc !== current.end.isoUtc
  ) {
    changes.push({
      field: 'time',
      label: 'Horaire',
      before: formatEventTimeWindow(previous),
      after: formatEventTimeWindow(current),
    });
  }

  const prevRooms = formatRooms(previous);
  const currRooms = formatRooms(current);
  if (prevRooms !== currRooms) {
    changes.push({
      field: 'rooms',
      label: 'Salle',
      before: prevRooms,
      after: currRooms,
    });
  }

  if (previous.subject !== current.subject) {
    changes.push({
      field: 'subject',
      label: 'Intitulé',
      before: previous.subject,
      after: current.subject,
    });
  }

  if (previous.type !== current.type || previous.rawType !== current.rawType) {
    changes.push({
      field: 'type',
      label: 'Type',
      before: previous.rawType ?? previous.type,
      after: current.rawType ?? current.type,
    });
  }

  const prevTeachers = formatList(previous.teachers, 'Non précisé');
  const currTeachers = formatList(current.teachers, 'Non précisé');
  if (prevTeachers !== currTeachers) {
    changes.push({
      field: 'teachers',
      label: 'Enseignant',
      before: prevTeachers,
      after: currTeachers,
    });
  }

  const prevGroups = formatList(
    previous.groups.map((g) => g.canonicalKey),
    '',
  );
  const currGroups = formatList(
    current.groups.map((g) => g.canonicalKey),
    '',
  );
  if (prevGroups !== currGroups) {
    changes.push({
      field: 'groups',
      label: 'Groupes',
      before: formatList(
        previous.groups.map((g) => g.label),
        'Aucun groupe',
      ),
      after: formatList(
        current.groups.map((g) => g.label),
        'Aucun groupe',
      ),
    });
  }

  return changes;
}

/**
 * Computes a synchronization diff between a previous cached schedule and a newly fetched schedule,
 * keyed by UID and tracking SEQUENCE, LAST-MODIFIED, and concrete field changes.
 */
export function computeScheduleDiff(
  previousEvents: CourseEvent[],
  nextEvents: CourseEvent[],
  nowIso: string = new Date().toISOString(),
): ScheduleDiff {
  const prevByUid = new Map<string, CourseEvent>();
  for (const ev of previousEvents) {
    prevByUid.set(ev.uid, ev);
  }

  const nextByUid = new Map<string, CourseEvent>();
  for (const ev of nextEvents) {
    nextByUid.set(ev.uid, ev);
  }

  const added: CourseEvent[] = [];
  const removed: CourseEvent[] = [];
  const modified: ModifiedEventEntry[] = [];
  let unchangedCount = 0;

  for (const nextEv of nextEvents) {
    const prevEv = prevByUid.get(nextEv.uid);
    if (!prevEv) {
      added.push(nextEv);
      continue;
    }

    const sequenceChanged = prevEv.sequence !== nextEv.sequence;
    const lastModifiedChanged = prevEv.lastModifiedUtc !== nextEv.lastModifiedUtc;
    const changes = detectEventChanges(prevEv, nextEv);

    if (changes.length > 0 || sequenceChanged || lastModifiedChanged) {
      if (changes.length === 0) {
        changes.push({
          field: 'metadata',
          label: 'Mise à jour ADE',
          before: prevEv.updatedAtLabel ?? `seq ${prevEv.sequence}`,
          after: nextEv.updatedAtLabel ?? `seq ${nextEv.sequence}`,
        });
      }
      modified.push({
        uid: nextEv.uid,
        previous: prevEv,
        current: nextEv,
        changes,
        sequenceChanged,
        lastModifiedChanged,
      });
    } else {
      unchangedCount += 1;
    }
  }

  for (const prevEv of previousEvents) {
    if (!nextByUid.has(prevEv.uid)) {
      removed.push(prevEv);
    }
  }

  return {
    computedAtUtc: nowIso,
    added,
    removed,
    modified,
    unchangedCount,
    hasChanges: added.length > 0 || removed.length > 0 || modified.length > 0,
  };
}

/**
 * Computes a synchronization diff strictly scoped to the student's selected groups.
 * Returns null when no groups are selected so unrelated formations never trigger alerts.
 */
export function computeScopedScheduleDiff(
  previousIndex: ScheduleIndex | null,
  nextIndex: ScheduleIndex,
  selectedGroupKeys: string[],
  nowIso: string = new Date().toISOString(),
): ScheduleDiff | null {
  if (!previousIndex || selectedGroupKeys.length === 0) {
    return null;
  }
  const prevScoped = queryEventsByGroups(previousIndex, selectedGroupKeys);
  const nextScoped = queryEventsByGroups(nextIndex, selectedGroupKeys);
  return computeScheduleDiff(prevScoped, nextScoped, nowIso);
}

/**
 * Determines whether a course was modified recently relative to a reference timestamp
 * (e.g. calendar export DTSTAMP or current time), useful to highlight recent ADE updates
 * even on the very first import.
 */
export function isRecentlyUpdatedEvent(
  event: CourseEvent,
  referenceIsoUtc: string,
  windowHours = 72,
): boolean {
  const targetIso = event.lastModifiedUtc ?? event.updatedAtUtc;
  if (!targetIso) {
    return false;
  }
  const refMs = Date.parse(referenceIsoUtc);
  const modMs = Date.parse(targetIso);
  if (Number.isNaN(refMs) || Number.isNaN(modMs)) {
    return false;
  }
  const deltaHours = (refMs - modMs) / 3_600_000;
  return deltaHours >= 0 && deltaHours <= windowHours;
}
