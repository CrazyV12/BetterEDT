import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { CourseDetailModal } from '../components/CourseDetailModal';
import { DayView } from '../components/DayView';
import { SettingsModal } from '../components/SettingsModal';
import { UcaResourceModal } from '../components/UcaResourceModal';
import { UcaResourcePicker } from '../components/UcaResourcePicker';
import { UpcomingView } from '../components/UpcomingView';
import { WeekView } from '../components/WeekView';
import { CourseEvent } from '../core/types';
import { CalendarViewMode } from '../data/storage';
import { useSchedule } from '../state/ScheduleContext';
import {
  addDaysToDateKey,
  formatMonthYear,
  getIsoWeekNumber,
  getMondayOfWeek,
  getTodayParisDateKey,
} from '../utils/dateUtils';

const DESKTOP_VIEW_MODES: { id: CalendarViewMode; label: string }[] = [
  { id: 'week', label: 'Semaine' },
  { id: 'day', label: 'Jour' },
  { id: 'upcoming', label: 'À venir' },
];

export function ScheduleScreen() {
  const {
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
  } = useSchedule();

  const { width } = useWindowDimensions();
  const isTablet = width >= 720;
  const isDesktop = width >= 1024;
  const isWeb = Platform.OS === 'web';

  const todayDateKey = getTodayParisDateKey();
  const [activeDateKey, setActiveDateKey] = useState<string>(todayDateKey);
  const [selectedEvent, setSelectedEvent] = useState<CourseEvent | null>(null);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [ucaPickerVisible, setUcaPickerVisible] = useState(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  // Sync browser body background & iOS Safari theme-color meta tag with active theme
  useEffect(() => {
    if (!isWeb || typeof document === 'undefined') return;
    document.body.style.backgroundColor = theme.bg;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme.bg);
    }
  }, [isWeb, theme.bg]);

  // Desktop keyboard shortcuts on Web (ArrowLeft/ArrowRight, T = Today, R = Refresh, Escape)
  useEffect(() => {
    if (!isWeb || typeof window === 'undefined' || needsOnboarding) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) {
        return;
      }

      if (e.key === 'Escape') {
        if (selectedEvent) setSelectedEvent(null);
        else if (ucaPickerVisible) setUcaPickerVisible(false);
        else if (settingsVisible) setSettingsVisible(false);
        return;
      }

      if (selectedEvent || settingsVisible || ucaPickerVisible) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'ArrowLeft') {
        if (preferences.viewMode === 'week') {
          e.preventDefault();
          setActiveDateKey((prev) => addDaysToDateKey(prev, -7));
        } else if (preferences.viewMode === 'day') {
          e.preventDefault();
          setActiveDateKey((prev) => addDaysToDateKey(prev, -1));
        }
      } else if (e.key === 'ArrowRight') {
        if (preferences.viewMode === 'week') {
          e.preventDefault();
          setActiveDateKey((prev) => addDaysToDateKey(prev, 7));
        } else if (preferences.viewMode === 'day') {
          e.preventDefault();
          setActiveDateKey((prev) => addDaysToDateKey(prev, 1));
        }
      } else if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        setActiveDateKey(todayDateKey);
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        void refreshCurrentSource();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isWeb,
    needsOnboarding,
    preferences.viewMode,
    refreshCurrentSource,
    selectedEvent,
    settingsVisible,
    todayDateKey,
    ucaPickerVisible,
  ]);

  const isViewingCurrentPeriod = useMemo(() => {
    if (preferences.viewMode === 'upcoming') return true;
    if (preferences.viewMode === 'day') return activeDateKey === todayDateKey;
    return getMondayOfWeek(activeDateKey) === getMondayOfWeek(todayDateKey);
  }, [activeDateKey, preferences.viewMode, todayDateKey]);

  const headerTitle = useMemo(() => {
    if (preferences.viewMode === 'upcoming') {
      return 'Cours à venir';
    }
    return formatMonthYear(activeDateKey);
  }, [activeDateKey, preferences.viewMode]);

  const headerSubtitle = useMemo(() => {
    if (isOfflineFallback) return 'Mode hors-ligne';
    if (preferences.viewMode === 'week') {
      return `Semaine ${getIsoWeekNumber(activeDateKey)}`;
    }
    if (preferences.viewMode === 'day') {
      return 'Vue jour';
    }
    return `${visibleEvents.length} cours programmés`;
  }, [
    activeDateKey,
    isOfflineFallback,
    preferences.viewMode,
    visibleEvents.length,
  ]);

  const handleOpenDayFromWeek = useCallback(
    (dateKey: string) => {
      setActiveDateKey(dateKey);
      setViewMode('day');
    },
    [setViewMode],
  );

  const handleToggleSaturday = useCallback(
    (val: boolean) => {
      updatePreferences({ showSaturday: val });
    },
    [updatePreferences],
  );

  if (isHydrating) {
    return (
      <SafeAreaView
        style={[styles.loadingContainer, { backgroundColor: theme.bg }]}
      >
        <StatusBar style={theme.isDark ? 'light' : 'dark'} />
        <ActivityIndicator size="small" color={theme.accent} />
      </SafeAreaView>
    );
  }

  // First-launch minimalist UCA group selector
  if (needsOnboarding) {
    return (
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: theme.bg }]}
        edges={['top', 'bottom']}
      >
        <StatusBar style={theme.isDark ? 'light' : 'dark'} />
        <View
          style={[
            styles.onboardingBody,
            isTablet && styles.tabletCentered,
          ]}
        >
          <UcaResourcePicker
            mode="onboarding"
            theme={theme}
            initialSelectedIds={ucaResourceIds}
            isSubmitting={isSyncing}
            errorMessage={onboardingError}
            onConfirm={async (ids) => {
              setOnboardingError(null);
              const res = await selectUcaResources(ids);
              if (!res.ok && res.error) {
                setOnboardingError(res.error);
              }
            }}
            onUseOfflineDemo={useOfflineDemo}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.bg }]}
      edges={['top', 'bottom']}
    >
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />

      <View style={[styles.shell, isDesktop && styles.desktopShell]}>
      {/* Uniform, minimalist top header */}
      <View
        style={[
          styles.topHeader,
          { paddingHorizontal: isTablet ? 24 : 16 },
        ]}
      >
        <View style={styles.titleBlock}>
          <Text
            style={[
              styles.headerTitle,
              {
                color: theme.textPrimary,
                fontSize: isTablet ? 26 : 22,
              },
            ]}
            numberOfLines={1}
          >
            {headerTitle}
          </Text>
          <Text
            style={[styles.headerSubtitle, { color: theme.textSecondary }]}
            numberOfLines={1}
          >
            {headerSubtitle}
          </Text>
        </View>

        {/* Inline view switcher on tablet & desktop */}
        {isTablet && (
          <View
            style={[
              styles.desktopViewSwitcher,
              { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
            ]}
          >
            {DESKTOP_VIEW_MODES.map((mode) => {
              const active = preferences.viewMode === mode.id;
              return (
                <Pressable
                  key={mode.id}
                  onPress={() => setViewMode(mode.id)}
                  style={({ pressed }) => [
                    styles.desktopViewBtn,
                    active && { backgroundColor: theme.surface },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.desktopViewBtnText,
                      {
                        color: active ? theme.accent : theme.textSecondary,
                      },
                    ]}
                  >
                    {mode.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <View style={styles.headerActions}>
          {!isViewingCurrentPeriod && (
            <Pressable
              onPress={() => setActiveDateKey(todayDateKey)}
              style={({ pressed }) => [
                styles.todayPill,
                { backgroundColor: theme.accentSoft },
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.todayPillText, { color: theme.accent }]}>
                Aujourd’hui
              </Text>
            </Pressable>
          )}

          {isWeb && (
            <Pressable
              onPress={() => void refreshCurrentSource()}
              disabled={isSyncing}
              style={({ pressed }) => [
                styles.settingsBtn,
                { backgroundColor: theme.surfaceSubtle },
                pressed && styles.pressed,
              ]}
              accessibilityLabel="Actualiser"
            >
              {isSyncing ? (
                <ActivityIndicator size="small" color={theme.accent} />
              ) : (
                <Ionicons
                  name="refresh-outline"
                  size={19}
                  color={theme.textPrimary}
                />
              )}
            </Pressable>
          )}

          <Pressable
            onPress={() => setSettingsVisible(true)}
            style={({ pressed }) => [
              styles.settingsBtn,
              { backgroundColor: theme.surfaceSubtle },
              pressed && styles.pressed,
            ]}
            accessibilityLabel="Paramètres"
          >
            <Ionicons
              name="settings-outline"
              size={20}
              color={theme.textPrimary}
            />
          </Pressable>
        </View>
      </View>

      {/* Subtle offline / error notice */}
      {syncError && (
        <View
          style={[
            styles.noticeBanner,
            {
              backgroundColor: theme.dangerSoft,
              marginHorizontal: isTablet ? 24 : 14,
            },
          ]}
        >
          <Ionicons
            name="cloud-offline-outline"
            size={15}
            color={theme.danger}
          />
          <Text
            style={[styles.noticeText, { color: theme.danger }]}
            numberOfLines={2}
          >
            {syncError}
          </Text>
        </View>
      )}

      {/* Subtle diff notice when changes were detected */}
      {lastDiff && lastDiff.hasChanges && (
        <Pressable
          style={[
            styles.noticeBanner,
            {
              backgroundColor: theme.warningSoft,
              marginHorizontal: isTablet ? 24 : 14,
            },
          ]}
          onPress={() => {
            const firstChanged =
              lastDiff.modified[0]?.current ?? lastDiff.added[0];
            if (firstChanged) {
              setActiveDateKey(firstChanged.start.dateKey);
              setSelectedEvent(firstChanged);
            }
          }}
        >
          <Ionicons name="sparkles" size={14} color={theme.warningText} />
          <Text
            style={[styles.noticeText, { color: theme.warningText }]}
            numberOfLines={1}
          >
            Changements : {lastDiff.modified.length} modifié(s),{' '}
            {lastDiff.added.length} ajouté(s)
          </Text>
          <Pressable onPress={clearDiffBanner} hitSlop={8}>
            <Ionicons name="close" size={15} color={theme.warningText} />
          </Pressable>
        </Pressable>
      )}

      {/* Main Content View */}
      <View style={styles.content}>
        {preferences.viewMode === 'week' && (
          <WeekView
            weekAnchorDateKey={activeDateKey}
            todayDateKey={todayDateKey}
            showSaturday={preferences.showSaturday}
            onChangeWeekAnchor={setActiveDateKey}
            onOpenDay={handleOpenDayFromWeek}
            eventsByDate={eventsByDate}
            getEventHighlight={getEventHighlight}
            onSelectEvent={setSelectedEvent}
            isRefreshing={isSyncing}
            onRefresh={refreshCurrentSource}
            theme={theme}
          />
        )}

        {preferences.viewMode === 'day' && (
          <DayView
            selectedDateKey={activeDateKey}
            todayDateKey={todayDateKey}
            onSelectDateKey={setActiveDateKey}
            eventsByDate={eventsByDate}
            getEventHighlight={getEventHighlight}
            onSelectEvent={setSelectedEvent}
            isRefreshing={isSyncing}
            onRefresh={refreshCurrentSource}
            theme={theme}
          />
        )}

        {preferences.viewMode === 'upcoming' && (
          <UpcomingView
            todayDateKey={todayDateKey}
            events={visibleEvents}
            getEventHighlight={getEventHighlight}
            onSelectEvent={setSelectedEvent}
            isRefreshing={isSyncing}
            onRefresh={refreshCurrentSource}
            theme={theme}
          />
        )}
      </View>

      {/* Modals */}
      <CourseDetailModal
        event={selectedEvent}
        highlight={
          selectedEvent ? getEventHighlight(selectedEvent) : { status: null }
        }
        theme={theme}
        onClose={() => setSelectedEvent(null)}
      />

      <SettingsModal
        visible={settingsVisible}
        theme={theme}
        preferences={preferences}
        sourceMode={sourceMode}
        sourceUrl={sourceUrl}
        ucaResourceCount={ucaResourceIds.length}
        lastSyncAtUtc={lastSyncAtUtc}
        isSyncing={isSyncing}
        onSelectViewMode={setViewMode}
        onSelectTheme={setThemePreference}
        onToggleSaturday={handleToggleSaturday}
        onOpenUcaPicker={() => setUcaPickerVisible(true)}
        onImportUrl={importFromUrl}
        onResetApp={resetAppData}
        onClose={() => setSettingsVisible(false)}
      />

      <UcaResourceModal
        visible={ucaPickerVisible}
        theme={theme}
        selectedResourceIds={ucaResourceIds}
        isSyncing={isSyncing}
        onConfirm={selectUcaResources}
        onClose={() => setUcaPickerVisible(false)}
      />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  shell: {
    flex: 1,
    width: '100%',
  },
  desktopShell: {
    maxWidth: 1240,
    alignSelf: 'center',
  },
  desktopViewSwitcher: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 2,
  },
  desktopViewBtn: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 9,
  },
  desktopViewBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  onboardingBody: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
  },
  tabletCentered: {
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    paddingBottom: 8,
    gap: 12,
  },
  titleBlock: {
    flex: 1,
  },
  headerTitle: {
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  headerSubtitle: {
    fontSize: 12.5,
    fontWeight: '500',
    marginTop: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  todayPill: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 18,
  },
  todayPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  settingsBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.72,
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  content: {
    flex: 1,
  },
});
