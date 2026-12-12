export interface RawIcsProperty {
  name: string;
  params: Record<string, string>;
  rawValue: string;
  value: string;
}

export interface RawIcsEvent {
  uid: string;
  summary: string;
  location: string;
  description: string;
  dtStart: string;
  dtEnd: string;
  dtStamp: string | null;
  created: string | null;
  lastModified: string | null;
  sequence: number;
  dtStartTzid?: string;
  dtEndTzid?: string;
  properties: Record<string, RawIcsProperty>;
}

export interface RawIcsCalendar {
  prodId: string | null;
  version: string | null;
  method: string | null;
  calScale: string | null;
  events: RawIcsEvent[];
}

export interface ParisDateTime {
  /** ISO-8601 instant in UTC, e.g. "2026-12-15T06:45:00.000Z" */
  isoUtc: string;
  /** ISO-8601 instant in Europe/Paris, e.g. "2026-12-15T07:45:00+01:00" */
  isoParis: string;
  /** Calendar date in Europe/Paris: "YYYY-MM-DD" */
  dateKey: string;
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number; // 0..23
  minute: number; // 0..59
  second: number; // 0..59
  /** 0 = Sunday, 1 = Monday, ..., 6 = Saturday */
  dayOfWeek: number;
  /** Offset from UTC in minutes (+60 in winter CET, +120 in summer CEST) */
  offsetMinutes: number;
  /** Formatted "HH:mm" in Europe/Paris */
  timeLabel: string;
}

export type CourseType = 'CM' | 'TD' | 'TP' | 'EXAMEN' | 'TUTORAT' | 'AUTRE';

export type RawCourseType =
  | 'CM'
  | 'TD'
  | 'TP'
  | 'EVT'
  | 'CC'
  | 'EXAMEN'
  | 'TUTORAT'
  | null;

export interface RoomInfo {
  raw: string;
  name: string;
  building: string | null;
  features: string[];
  isPending: boolean;
}

export interface GroupInfo {
  /** Original string from ADE DESCRIPTION */
  raw: string;
  /** Accent-insensitive, case-insensitive, whitespace-normalized key for deduplication & matching */
  canonicalKey: string;
  /** Best display label */
  label: string;
}

export interface GroupOption extends GroupInfo {
  eventCount: number;
}

export interface CourseEvent {
  uid: string;
  sequence: number;
  dtStampUtc: string | null;
  lastModifiedUtc: string | null;
  updatedAtLabel: string | null;
  updatedAtUtc: string | null;
  start: ParisDateTime;
  end: ParisDateTime;
  durationMinutes: number;
  type: CourseType;
  rawType: RawCourseType;
  isAmenagementExamen: boolean;
  subject: string;
  rawSummary: string;
  rooms: RoomInfo[];
  rawLocation: string;
  groups: GroupInfo[];
  teachers: string[];
  tools: string[];
  notes: string[];
  rawDescription: string;
}

export interface ParsedCalendar {
  prodId: string | null;
  exportedAtUtc: string | null;
  events: CourseEvent[];
  allGroups: GroupInfo[];
}

export type ChangeField =
  | 'time'
  | 'rooms'
  | 'subject'
  | 'type'
  | 'teachers'
  | 'groups'
  | 'metadata';

export interface EventFieldChange {
  field: ChangeField;
  label: string;
  before: string;
  after: string;
}

export interface ModifiedEventEntry {
  uid: string;
  previous: CourseEvent;
  current: CourseEvent;
  changes: EventFieldChange[];
  sequenceChanged: boolean;
  lastModifiedChanged: boolean;
}

export interface ScheduleDiff {
  computedAtUtc: string;
  added: CourseEvent[];
  removed: CourseEvent[];
  modified: ModifiedEventEntry[];
  unchangedCount: number;
  hasChanges: boolean;
}
