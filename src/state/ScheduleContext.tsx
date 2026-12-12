import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useColorScheme } from 'react-native';
import { parseAdeCalendar } from '../core/ics';
import {
  buildScheduleIndex,
  groupEventsByDate,
  ScheduleIndex,
} from '../core/index/scheduleIndex';
import {
  computeScheduleDiff,
  isRecentlyUpdatedEvent,
} from '../core/sync/diffEngine';
import {
  CourseEvent,
  ModifiedEventEntry,
  ParsedCalendar,
  ScheduleDiff,
} from '../core/types';
import {
  buildUcaCalendarUrl,
  parseUcaResourceIdsFromUrl,
} from '../core/uca/ucaUrlBuilder';
import { AdeFetchError, fetchAdeIcsFromUrl } from '../data/adeFetcher';
import {
  CalendarViewMode,
  clearAllAppStorage,
  DEFAULT_PREFERENCES,
  loadPersistedScheduleState,
  saveScheduleSnapshot,
  saveUserPreferences,
  SourceMode,
  ThemePreference,
  UserPreferences,
} from '../data/storage';
import { V1_ICS } from '../data/v1Ics';
import { AppTheme, DARK_THEME, LIGHT_THEME } from '../theme/theme';

export interface EventHighlightInfo {
  status: 'added' | 'modified' | 'recent' | null;
  diffEntry?: ModifiedEventEntry;
}

interface ScheduleContextValue {
  isHydrating: boolean;
  isSyncing: boolean;
  isOfflineFallback: boolean;
  syncError: string | null;
  needsOnboarding: boolean;
  sourceMode: SourceMode;
  sourceUrl: string;
  ucaResourceIds: number[];
  lastSyncAtUtc: string | null;
  preferences: UserPreferences;
  theme: AppTheme;
  visibleEvents: CourseEvent[];
  eventsByDate: Map<string, CourseEvent[]>;
  lastDiff: ScheduleDiff | null;
  getEventHighlight: (event: CourseEvent) => EventHighlightInfo;
  selectUcaResources: (
    resourceIds: number[],
  ) => Promise<{ ok: boolean; error?: string }>;
  importFromUrl: (url: string) => Promise<{ ok: boolean; error?: string }>;
  useOfflineDemo: () => Promise<void>;
  refreshCurrentSource: () => Promise<void>;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  setViewMode: (mode: CalendarViewMode) => Promise<void>;
  setThemePreference: (theme: ThemePreference) => Promise<void>;
  resetAppData: () => Promise<void>;
  clearDiffBanner: () => void;
}

const ScheduleContext = createContext<ScheduleContextValue | null>(null);

export function ScheduleProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();

  const [isHydrating, setIsHydrating] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isOfflineFallback, setIsOfflineFallback] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [scheduleIndex, setScheduleIndex] = useState<ScheduleIndex | null>(null);
  const [sourceMode, setSourceMode] = useState<SourceMode>('none');
  const [sourceUrl, setSourceUrl] = useState('');
  const [ucaResourceIds, setUcaResourceIds] = useState<number[]>([]);
  const [lastSyncAtUtc, setLastSyncAtUtc] = useState<string | null>(null);
  const [lastDiff, setLastDiff] = useState<ScheduleDiff | null>(null);
  const [preferences, setPreferences] =
    useState<UserPreferences>(DEFAULT_PREFERENCES);

  const hasAutoRefreshed = useRef(false);

  // Auto-dismiss transient cooldown / rate-limit notices after 4.5 seconds
  useEffect(() => {
    if (!syncError) return undefined;
    const timer = setTimeout(() => setSyncError(null), 4500);
    return () => clearTimeout(timer);
  }, [syncError]);

  const theme = useMemo<AppTheme>(() => {
    if (preferences.theme === 'dark') return DARK_THEME;
    if (preferences.theme === 'light') return LIGHT_THEME;
    return systemScheme === 'dark' ? DARK_THEME : LIGHT_THEME;
  }, [preferences.theme, systemScheme]);

  // Fast hydration from offline cache + automatic background refresh on app launch
  useEffect(() => {
    let active = true;
    (async () => {
      let initialIndex: ScheduleIndex | null = null;
      let initialMode: SourceMode = 'none';
      let initialUrl = '';
      let initialResourceIds: number[] = [];

      try {
        const persisted = await loadPersistedScheduleState();
        if (!active) return;

        setPreferences(persisted.preferences);
        initialMode = persisted.sourceMode;
        initialUrl = persisted.sourceUrl;
        initialResourceIds = persisted.ucaResourceIds;

        setSourceMode(initialMode);
        setSourceUrl(initialUrl);
        setUcaResourceIds(initialResourceIds);
        setLastSyncAtUtc(persisted.lastSyncAtUtc);
        setLastDiff(persisted.lastDiff);

        if (
          (initialMode === 'uca' || initialMode === 'url') &&
          persisted.cachedIcs
        ) {
          initialIndex = buildScheduleIndex(
            parseAdeCalendar(persisted.cachedIcs),
          );
          setScheduleIndex(initialIndex);
        } else if (initialMode === 'local') {
          initialIndex = buildScheduleIndex(parseAdeCalendar(V1_ICS));
          setScheduleIndex(initialIndex);
        }
      } catch {
        if (!active) return;
      } finally {
        if (active) {
          setIsHydrating(false);
        }
      }

      // Automatic silent/smooth refresh on every app open when a remote source is configured
      if (!active || hasAutoRefreshed.current) return;
      hasAutoRefreshed.current = true;

      const remoteUrl =
        initialMode === 'uca' && initialResourceIds.length > 0
          ? buildUcaCalendarUrl(initialResourceIds)
          : initialMode === 'url' && initialUrl
          ? initialUrl
          : null;

      if (remoteUrl) {
        setIsSyncing(true);
        try {
          const freshIcs = await fetchAdeIcsFromUrl(remoteUrl, {
            mode: 'auto',
          });
          if (!active) return;
          const nextCal = parseAdeCalendar(freshIcs);
          const nextIdx = buildScheduleIndex(nextCal);
          const nowIso = new Date().toISOString();
          const diff = initialIndex
            ? computeScheduleDiff(initialIndex.events, nextIdx.events, nowIso)
            : null;
          const validDiff = diff && diff.hasChanges ? diff : null;

          setScheduleIndex(nextIdx);
          setLastSyncAtUtc(nowIso);
          setLastDiff(validDiff);
          setIsOfflineFallback(false);
          setSyncError(null);

          await saveScheduleSnapshot({
            rawIcs: freshIcs,
            sourceMode: initialMode,
            sourceUrl: initialMode === 'url' ? initialUrl : remoteUrl,
            ucaResourceIds: initialResourceIds,
            lastSyncAtUtc: nowIso,
            lastDiff: validDiff,
          });
        } catch (err) {
          if (!active) return;
          if (err instanceof AdeFetchError && err.isSilentSkip) {
            // Cache is still fresh (< 5 min): skip network call silently
            return;
          }
          if (err instanceof AdeFetchError && err.isNetworkError) {
            setIsOfflineFallback(true);
          }
        } finally {
          if (active) setIsSyncing(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const applyCalendar = useCallback(
    async (params: {
      nextCalendar: ParsedCalendar;
      nextMode: SourceMode;
      nextUrl: string;
      nextResourceIds: number[];
      rawIcs: string | null;
      withDiff: boolean;
    }) => {
      const nextIndex = buildScheduleIndex(params.nextCalendar);
      const nowIso = new Date().toISOString();
      const diff =
        params.withDiff && scheduleIndex
          ? computeScheduleDiff(scheduleIndex.events, nextIndex.events, nowIso)
          : null;
      const validDiff = diff && diff.hasChanges ? diff : null;

      setScheduleIndex(nextIndex);
      setSourceMode(params.nextMode);
      setSourceUrl(params.nextUrl);
      setUcaResourceIds(params.nextResourceIds);
      setLastSyncAtUtc(nowIso);
      setLastDiff(validDiff);
      setIsOfflineFallback(false);
      setSyncError(null);

      await saveScheduleSnapshot({
        rawIcs: params.rawIcs,
        sourceMode: params.nextMode,
        sourceUrl: params.nextUrl,
        ucaResourceIds: params.nextResourceIds,
        lastSyncAtUtc: nowIso,
        lastDiff: validDiff,
      });
    },
    [scheduleIndex],
  );

  const selectUcaResources = useCallback(
    async (
      resourceIds: number[],
    ): Promise<{ ok: boolean; error?: string }> => {
      if (resourceIds.length === 0) {
        return {
          ok: false,
          error: 'Sélectionnez au moins un groupe.',
        };
      }

      setIsSyncing(true);
      setSyncError(null);
      try {
        const url = buildUcaCalendarUrl(resourceIds);
        const icsText = await fetchAdeIcsFromUrl(url, { mode: 'manual' });
        const parsed = parseAdeCalendar(icsText);

        const sameIds =
          sourceMode === 'uca' &&
          resourceIds.length === ucaResourceIds.length &&
          resourceIds.every((id) => ucaResourceIds.includes(id));

        await applyCalendar({
          nextCalendar: parsed,
          nextMode: 'uca',
          nextUrl: url,
          nextResourceIds: resourceIds,
          rawIcs: icsText,
          withDiff: sameIds,
        });
        return { ok: true };
      } catch (err) {
        if (err instanceof AdeFetchError && err.isSilentSkip) {
          return { ok: true };
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Impossible de charger votre emploi du temps.';
        if (
          err instanceof AdeFetchError &&
          err.isNetworkError &&
          scheduleIndex
        ) {
          setIsOfflineFallback(true);
        }
        setSyncError(message);
        return { ok: false, error: message };
      } finally {
        setIsSyncing(false);
      }
    },
    [applyCalendar, scheduleIndex, sourceMode, ucaResourceIds],
  );

  const importFromUrl = useCallback(
    async (url: string): Promise<{ ok: boolean; error?: string }> => {
      setIsSyncing(true);
      setSyncError(null);
      try {
        const trimmed = url.trim();
        const icsText = await fetchAdeIcsFromUrl(trimmed, { mode: 'manual' });
        const parsed = parseAdeCalendar(icsText);
        if (parsed.events.length === 0) {
          const msg = 'Aucun cours trouvé dans ce calendrier.';
          setSyncError(msg);
          return { ok: false, error: msg };
        }

        const detectedUcaIds = parseUcaResourceIdsFromUrl(trimmed);
        const sameSource =
          sourceMode === 'url' && sourceUrl.trim() === trimmed;

        await applyCalendar({
          nextCalendar: parsed,
          nextMode: detectedUcaIds ? 'uca' : 'url',
          nextUrl: trimmed,
          nextResourceIds: detectedUcaIds ?? [],
          rawIcs: icsText,
          withDiff: sameSource,
        });
        return { ok: true };
      } catch (err) {
        if (err instanceof AdeFetchError && err.isSilentSkip) {
          return { ok: true };
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Erreur lors de la synchronisation.';
        if (
          err instanceof AdeFetchError &&
          err.isNetworkError &&
          scheduleIndex
        ) {
          setIsOfflineFallback(true);
        }
        setSyncError(message);
        return { ok: false, error: message };
      } finally {
        setIsSyncing(false);
      }
    },
    [applyCalendar, scheduleIndex, sourceMode, sourceUrl],
  );

  const useOfflineDemo = useCallback(async () => {
    setIsSyncing(true);
    try {
      const parsed = parseAdeCalendar(V1_ICS);
      await applyCalendar({
        nextCalendar: parsed,
        nextMode: 'local',
        nextUrl: '',
        nextResourceIds: [],
        rawIcs: null,
        withDiff: false,
      });
    } finally {
      setIsSyncing(false);
    }
  }, [applyCalendar]);

  const refreshCurrentSource = useCallback(async () => {
    if (sourceMode === 'uca' && ucaResourceIds.length > 0) {
      await selectUcaResources(ucaResourceIds);
      return;
    }
    if (sourceMode === 'url' && sourceUrl) {
      await importFromUrl(sourceUrl);
      return;
    }
    if (sourceMode === 'local') {
      setIsSyncing(true);
      await new Promise((resolve) => setTimeout(resolve, 450));
      try {
        const parsed = parseAdeCalendar(V1_ICS);
        await applyCalendar({
          nextCalendar: parsed,
          nextMode: 'local',
          nextUrl: '',
          nextResourceIds: [],
          rawIcs: null,
          withDiff: true,
        });
      } finally {
        setIsSyncing(false);
      }
    }
  }, [
    applyCalendar,
    importFromUrl,
    selectUcaResources,
    sourceMode,
    sourceUrl,
    ucaResourceIds,
  ]);

  const updatePreferences = useCallback(
    async (patch: Partial<UserPreferences>) => {
      setPreferences((prev) => {
        const next = { ...prev, ...patch };
        saveUserPreferences(next);
        return next;
      });
    },
    [],
  );

  const setViewMode = useCallback(
    (viewMode: CalendarViewMode) => updatePreferences({ viewMode }),
    [updatePreferences],
  );

  const setThemePreference = useCallback(
    (themePref: ThemePreference) => updatePreferences({ theme: themePref }),
    [updatePreferences],
  );

  const clearDiffBanner = useCallback(() => {
    setLastDiff(null);
  }, []);

  const resetAppData = useCallback(async () => {
    await clearAllAppStorage();
    setScheduleIndex(null);
    setSourceMode('none');
    setSourceUrl('');
    setUcaResourceIds([]);
    setLastSyncAtUtc(null);
    setLastDiff(null);
    setIsOfflineFallback(false);
    setSyncError(null);
    setPreferences(DEFAULT_PREFERENCES);
  }, []);

  const visibleEvents = useMemo(
    () => scheduleIndex?.events ?? [],
    [scheduleIndex],
  );

  const eventsByDate = useMemo(
    () => groupEventsByDate(visibleEvents),
    [visibleEvents],
  );

  const modifiedMap = useMemo(() => {
    const map = new Map<string, ModifiedEventEntry>();
    if (lastDiff) {
      for (const entry of lastDiff.modified) {
        map.set(entry.uid, entry);
      }
    }
    return map;
  }, [lastDiff]);

  const addedUidSet = useMemo(() => {
    const set = new Set<string>();
    if (lastDiff) {
      for (const ev of lastDiff.added) {
        set.add(ev.uid);
      }
    }
    return set;
  }, [lastDiff]);

  const getEventHighlight = useCallback(
    (event: CourseEvent): EventHighlightInfo => {
      const diffEntry = modifiedMap.get(event.uid);
      if (diffEntry) {
        return { status: 'modified', diffEntry };
      }
      if (addedUidSet.has(event.uid)) {
        return { status: 'added' };
      }
      const refIso = scheduleIndex?.calendar.exportedAtUtc ?? lastSyncAtUtc;
      if (refIso && isRecentlyUpdatedEvent(event, refIso, 72)) {
        return { status: 'recent' };
      }
      return { status: null };
    },
    [
      addedUidSet,
      lastSyncAtUtc,
      modifiedMap,
      scheduleIndex?.calendar.exportedAtUtc,
    ],
  );

  const needsOnboarding = sourceMode === 'none';

  const value = useMemo<ScheduleContextValue>(
    () => ({
      isHydrating,
      isSyncing,
      isOfflineFallback,
      syncError,
      needsOnboarding,
      sourceMode,
      sourceUrl,
      ucaResourceIds,
      lastSyncAtUtc,
      preferences,
      theme,
      visibleEvents,
      eventsByDate,
      lastDiff,
      getEventHighlight,
      selectUcaResources,
      importFromUrl,
      useOfflineDemo,
      refreshCurrentSource,
      updatePreferences,
      setViewMode,
      setThemePreference,
      resetAppData,
      clearDiffBanner,
    }),
    [
      isHydrating,
      isSyncing,
      isOfflineFallback,
      syncError,
      needsOnboarding,
      sourceMode,
      sourceUrl,
      ucaResourceIds,
      lastSyncAtUtc,
      preferences,
      theme,
      visibleEvents,
      eventsByDate,
      lastDiff,
      getEventHighlight,
      selectUcaResources,
      importFromUrl,
      useOfflineDemo,
      refreshCurrentSource,
      updatePreferences,
      setViewMode,
      setThemePreference,
      resetAppData,
      clearDiffBanner,
    ],
  );

  return (
    <ScheduleContext.Provider value={value}>
      {children}
    </ScheduleContext.Provider>
  );
}

export function useSchedule(): ScheduleContextValue {
  const ctx = useContext(ScheduleContext);
  if (!ctx) {
    throw new Error('useSchedule must be used within a ScheduleProvider');
  }
  return ctx;
}
