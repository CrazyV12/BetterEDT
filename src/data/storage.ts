import AsyncStorage from '@react-native-async-storage/async-storage';
import { ScheduleDiff } from '../core/types';

const CHUNK_SIZE = 450_000;

export type SourceMode = 'none' | 'uca' | 'url' | 'local';
export type CalendarViewMode = 'week' | 'day' | 'upcoming';
export type ThemePreference = 'system' | 'light' | 'dark';

export interface UserPreferences {
  viewMode: CalendarViewMode;
  theme: ThemePreference;
  showSaturday: boolean;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  viewMode: 'week',
  theme: 'system',
  showSaturday: false,
};

const STORAGE_KEYS = {
  ICS_CHUNK_COUNT: '@mon_edt/ics_chunk_count_v5',
  ICS_CHUNK_PREFIX: '@mon_edt/ics_chunk_v5_',
  SOURCE_URL: '@mon_edt/source_url_v5',
  SOURCE_MODE: '@mon_edt/source_mode_v5',
  UCA_RESOURCE_IDS: '@mon_edt/uca_resource_ids_v5',
  LAST_SYNC_AT: '@mon_edt/last_sync_at_v5',
  LAST_DIFF: '@mon_edt/last_diff_v5',
  PREFERENCES: '@mon_edt/preferences_v5',
  CLEANUP_DONE: '@mon_edt/legacy_cleanup_v5',
} as const;

export interface PersistedScheduleState {
  cachedIcs: string | null;
  sourceUrl: string;
  sourceMode: SourceMode;
  ucaResourceIds: number[];
  lastSyncAtUtc: string | null;
  lastDiff: ScheduleDiff | null;
  preferences: UserPreferences;
}

function parseSourceMode(raw: string | null | undefined): SourceMode {
  if (raw === 'uca' || raw === 'url' || raw === 'local') {
    return raw;
  }
  return 'none';
}

/**
 * Removes all legacy storage keys (v1..v4) once so the app starts as a clean first-time user.
 */
async function cleanupLegacyKeysOnce(): Promise<void> {
  const alreadyCleaned = await AsyncStorage.getItem(STORAGE_KEYS.CLEANUP_DONE);
  if (alreadyCleaned === '1') return;

  const allKeys = await AsyncStorage.getAllKeys();
  const legacyKeys = allKeys.filter(
    (k) =>
      (k.startsWith('@mon_edt_uca/') || k.startsWith('@mon_edt/')) &&
      !k.endsWith('_v5') &&
      !k.startsWith(STORAGE_KEYS.ICS_CHUNK_PREFIX),
  );
  if (legacyKeys.length > 0) {
    await AsyncStorage.multiRemove(legacyKeys);
  }
  await AsyncStorage.setItem(STORAGE_KEYS.CLEANUP_DONE, '1');
}

/**
 * Completely wipes all persisted app data (cache, groups, preferences) to simulate a brand-new install.
 */
export async function clearAllAppStorage(): Promise<void> {
  const allKeys = await AsyncStorage.getAllKeys();
  const appKeys = allKeys.filter(
    (k) =>
      (k.startsWith('@mon_edt_uca/') || k.startsWith('@mon_edt/')) &&
      k !== '@mon_edt/rate_limit_v1',
  );
  if (appKeys.length > 0) {
    await AsyncStorage.multiRemove(appKeys);
  }
  await AsyncStorage.setItem(STORAGE_KEYS.CLEANUP_DONE, '1');
}

export async function loadPersistedScheduleState(): Promise<PersistedScheduleState> {
  await cleanupLegacyKeysOnce();

  const entries = await AsyncStorage.multiGet([
    STORAGE_KEYS.ICS_CHUNK_COUNT,
    STORAGE_KEYS.SOURCE_URL,
    STORAGE_KEYS.SOURCE_MODE,
    STORAGE_KEYS.UCA_RESOURCE_IDS,
    STORAGE_KEYS.LAST_SYNC_AT,
    STORAGE_KEYS.LAST_DIFF,
    STORAGE_KEYS.PREFERENCES,
  ]);

  const map = new Map(entries);
  const parseJson = <T>(key: string): T | null => {
    const raw = map.get(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  };

  const sourceMode = parseSourceMode(map.get(STORAGE_KEYS.SOURCE_MODE));
  const chunkCount = Number.parseInt(
    map.get(STORAGE_KEYS.ICS_CHUNK_COUNT) ?? '0',
    10,
  );

  let cachedIcs: string | null = null;
  if ((sourceMode === 'uca' || sourceMode === 'url') && chunkCount > 0) {
    const chunkKeys: string[] = [];
    for (let i = 0; i < chunkCount; i += 1) {
      chunkKeys.push(`${STORAGE_KEYS.ICS_CHUNK_PREFIX}${i}`);
    }
    const chunkEntries = await AsyncStorage.multiGet(chunkKeys);
    const chunkMap = new Map(chunkEntries);
    const parts: string[] = [];
    let valid = true;
    for (let i = 0; i < chunkCount; i += 1) {
      const part = chunkMap.get(`${STORAGE_KEYS.ICS_CHUNK_PREFIX}${i}`);
      if (part == null) {
        valid = false;
        break;
      }
      parts.push(part);
    }
    if (valid) {
      cachedIcs = parts.join('');
    }
  }

  const savedPrefs = parseJson<Partial<UserPreferences>>(
    STORAGE_KEYS.PREFERENCES,
  );
  const preferences: UserPreferences = {
    viewMode:
      savedPrefs?.viewMode === 'day' ||
      savedPrefs?.viewMode === 'upcoming' ||
      savedPrefs?.viewMode === 'week'
        ? savedPrefs.viewMode
        : DEFAULT_PREFERENCES.viewMode,
    theme:
      savedPrefs?.theme === 'light' ||
      savedPrefs?.theme === 'dark' ||
      savedPrefs?.theme === 'system'
        ? savedPrefs.theme
        : DEFAULT_PREFERENCES.theme,
    showSaturday:
      typeof savedPrefs?.showSaturday === 'boolean'
        ? savedPrefs.showSaturday
        : DEFAULT_PREFERENCES.showSaturday,
  };

  return {
    cachedIcs,
    sourceUrl: map.get(STORAGE_KEYS.SOURCE_URL) ?? '',
    sourceMode,
    ucaResourceIds: parseJson<number[]>(STORAGE_KEYS.UCA_RESOURCE_IDS) ?? [],
    lastSyncAtUtc: map.get(STORAGE_KEYS.LAST_SYNC_AT) ?? null,
    lastDiff: parseJson<ScheduleDiff>(STORAGE_KEYS.LAST_DIFF),
    preferences,
  };
}

async function clearOldIcsChunks(): Promise<void> {
  const prevCountRaw = await AsyncStorage.getItem(STORAGE_KEYS.ICS_CHUNK_COUNT);
  const prevCount = Number.parseInt(prevCountRaw ?? '0', 10);
  if (prevCount > 0) {
    const keysToRemove: string[] = [STORAGE_KEYS.ICS_CHUNK_COUNT];
    for (let i = 0; i < prevCount; i += 1) {
      keysToRemove.push(`${STORAGE_KEYS.ICS_CHUNK_PREFIX}${i}`);
    }
    await AsyncStorage.multiRemove(keysToRemove);
  }
}

export async function saveScheduleSnapshot(params: {
  rawIcs: string | null;
  sourceMode: SourceMode;
  sourceUrl: string;
  ucaResourceIds: number[];
  lastSyncAtUtc: string;
  lastDiff: ScheduleDiff | null;
}): Promise<void> {
  await clearOldIcsChunks();

  const pairs: [string, string][] = [
    [STORAGE_KEYS.SOURCE_MODE, params.sourceMode],
    [STORAGE_KEYS.SOURCE_URL, params.sourceUrl],
    [STORAGE_KEYS.UCA_RESOURCE_IDS, JSON.stringify(params.ucaResourceIds)],
    [STORAGE_KEYS.LAST_SYNC_AT, params.lastSyncAtUtc],
  ];

  if (
    (params.sourceMode === 'uca' || params.sourceMode === 'url') &&
    params.rawIcs
  ) {
    const raw = params.rawIcs;
    const totalChunks = Math.ceil(raw.length / CHUNK_SIZE);
    pairs.push([STORAGE_KEYS.ICS_CHUNK_COUNT, String(totalChunks)]);
    for (let i = 0; i < totalChunks; i += 1) {
      const slice = raw.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
      pairs.push([`${STORAGE_KEYS.ICS_CHUNK_PREFIX}${i}`, slice]);
    }
  }

  if (params.lastDiff) {
    pairs.push([STORAGE_KEYS.LAST_DIFF, JSON.stringify(params.lastDiff)]);
  } else {
    await AsyncStorage.removeItem(STORAGE_KEYS.LAST_DIFF);
  }

  await AsyncStorage.multiSet(pairs);
}

export async function saveUserPreferences(
  prefs: UserPreferences,
): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEYS.PREFERENCES, JSON.stringify(prefs));
}
