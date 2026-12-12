import React, { useCallback, useMemo, useRef } from 'react';
import {
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CourseEvent } from '../core/types';
import { EventHighlightInfo } from '../state/ScheduleContext';
import { AppTheme } from '../theme/theme';
import {
  addDaysToDateKey,
  formatDayHeader,
  formatShortDayPill,
  getWeekDateKeys,
} from '../utils/dateUtils';
import { CourseCard } from './CourseCard';
import {
  HorizontalAgendaPager,
  HorizontalAgendaPagerHandle,
} from './HorizontalAgendaPager';
import { PullToRefreshWrapper } from './PullToRefreshWrapper';

interface DayListPageProps {
  dateKey: string;
  events: CourseEvent[];
  getEventHighlight: (event: CourseEvent) => EventHighlightInfo;
  onSelectEvent: (event: CourseEvent) => void;
  onScrollTopChange?: (atTop: boolean) => void;
  theme: AppTheme;
}

const DayListPage = React.memo(function DayListPage({
  events,
  getEventHighlight,
  onSelectEvent,
  onScrollTopChange,
  theme,
}: DayListPageProps) {
  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!onScrollTopChange) return;
      onScrollTopChange(e.nativeEvent.contentOffset.y <= 2);
    },
    [onScrollTopChange],
  );

  const renderItem = useCallback(
    ({ item }: { item: CourseEvent }) => (
      <CourseCard
        event={item}
        highlight={getEventHighlight(item)}
        theme={theme}
        onPress={onSelectEvent}
      />
    ),
    [getEventHighlight, onSelectEvent, theme],
  );

  return (
    <FlatList
      data={events}
      keyExtractor={(item) => item.uid}
      renderItem={renderItem}
      onScroll={handleScroll}
      scrollEventThrottle={16}
      removeClippedSubviews
      initialNumToRender={10}
      maxToRenderPerBatch={10}
      windowSize={5}
      style={styles.list}
      contentContainerStyle={styles.listContent}
      showsVerticalScrollIndicator={false}
      ListEmptyComponent={
        <View style={styles.emptyBox}>
          <Ionicons name="sunny-outline" size={34} color={theme.textMuted} />
          <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
            Aucun cours ce jour
          </Text>
          <Text style={[styles.emptySub, { color: theme.textSecondary }]}>
            Glissez vers la gauche ou la droite pour voir les autres jours.
          </Text>
        </View>
      }
    />
  );
});

interface DayViewProps {
  selectedDateKey: string;
  todayDateKey: string;
  onSelectDateKey: (dateKey: string) => void;
  eventsByDate: Map<string, CourseEvent[]>;
  getEventHighlight: (event: CourseEvent) => EventHighlightInfo;
  onSelectEvent: (event: CourseEvent) => void;
  isRefreshing: boolean;
  onRefresh: () => void;
  theme: AppTheme;
}

export function DayView({
  selectedDateKey,
  todayDateKey,
  onSelectDateKey,
  eventsByDate,
  getEventHighlight,
  onSelectEvent,
  isRefreshing,
  onRefresh,
  theme,
}: DayViewProps) {
  const { width } = useWindowDimensions();
  const isTablet = width >= 720;
  const pagerRef = useRef<HorizontalAgendaPagerHandle>(null);
  const atScrollTopRef = useRef(true);

  const weekDays = useMemo(
    () => getWeekDateKeys(selectedDateKey, 7),
    [selectedDateKey],
  );

  const handleScrollTopChange = useCallback((atTop: boolean) => {
    atScrollTopRef.current = atTop;
  }, []);

  const handleNavigate = useCallback(
    (delta: -1 | 1) => {
      atScrollTopRef.current = true;
      onSelectDateKey(addDaysToDateKey(selectedDateKey, delta));
    },
    [onSelectDateKey, selectedDateKey],
  );

  const renderPage = useCallback(
    (targetKey: string) => (
      <DayListPage
        dateKey={targetKey}
        events={eventsByDate.get(targetKey) ?? []}
        getEventHighlight={getEventHighlight}
        onSelectEvent={onSelectEvent}
        onScrollTopChange={handleScrollTopChange}
        theme={theme}
      />
    ),
    [
      eventsByDate,
      getEventHighlight,
      handleScrollTopChange,
      onSelectEvent,
      theme,
    ],
  );

  return (
    <PullToRefreshWrapper
      theme={theme}
      isRefreshing={isRefreshing}
      onRefresh={onRefresh}
      enabledRef={atScrollTopRef}
    >
      <View style={[styles.container, isTablet && styles.tabletCentered]}>
        {/* Stationary day header & 7-day strip (stays fixed during swipe!) */}
        <View style={styles.fixedHeaderSection}>
          <View style={styles.dayNavRow}>
            <Pressable
              onPress={() => pagerRef.current?.slidePrev()}
              style={({ pressed }) => [
                styles.arrowBtn,
                { backgroundColor: theme.surfaceSubtle },
                pressed && styles.pressed,
              ]}
              hitSlop={8}
            >
              <Ionicons
                name="chevron-back"
                size={16}
                color={theme.textSecondary}
              />
            </Pressable>

            <Text style={[styles.dayTitle, { color: theme.textPrimary }]}>
              {formatDayHeader(selectedDateKey)}
            </Text>

            <Pressable
              onPress={() => pagerRef.current?.slideNext()}
              style={({ pressed }) => [
                styles.arrowBtn,
                { backgroundColor: theme.surfaceSubtle },
                pressed && styles.pressed,
              ]}
              hitSlop={8}
            >
              <Ionicons
                name="chevron-forward"
                size={16}
                color={theme.textSecondary}
              />
            </Pressable>
          </View>

          <View
            style={[
              styles.weekStripCard,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}
          >
            {weekDays.map((dateKey) => {
              const pill = formatShortDayPill(dateKey);
              const isSelected = dateKey === selectedDateKey;
              const isTodayCell = dateKey === todayDateKey;
              const hasCourses = (eventsByDate.get(dateKey)?.length ?? 0) > 0;

              return (
                <Pressable
                  key={dateKey}
                  onPress={() => {
                    atScrollTopRef.current = true;
                    onSelectDateKey(dateKey);
                  }}
                  style={[
                    styles.dayCell,
                    isTodayCell &&
                      !isSelected && {
                        backgroundColor: theme.accentSoft,
                      },
                    isSelected && {
                      backgroundColor: theme.accent,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.cellWeekday,
                      {
                        color: isSelected
                          ? theme.accentOnSolid
                          : isTodayCell
                          ? theme.accent
                          : theme.textMuted,
                      },
                    ]}
                  >
                    {pill.weekday}
                  </Text>
                  <Text
                    style={[
                      styles.cellDayNum,
                      {
                        color: isSelected
                          ? theme.accentOnSolid
                          : isTodayCell
                          ? theme.accent
                          : theme.textPrimary,
                      },
                    ]}
                  >
                    {pill.dayNum}
                  </Text>
                  <View
                    style={[
                      styles.courseDot,
                      {
                        backgroundColor: isSelected
                          ? theme.accentOnSolid
                          : theme.accent,
                        opacity: hasCourses ? 1 : 0,
                      },
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* ONLY the courses agenda slides smoothly 1:1 with the finger */}
        <HorizontalAgendaPager
          ref={pagerRef}
          currentDateKey={selectedDateKey}
          stepDays={1}
          renderPage={renderPage}
          onNavigate={handleNavigate}
        />
      </View>
    </PullToRefreshWrapper>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  tabletCentered: {
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  fixedHeaderSection: {
    paddingHorizontal: 14,
  },
  dayNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
  },
  arrowBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.72,
  },
  dayTitle: {
    fontSize: 14,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  weekStripCard: {
    flexDirection: 'row',
    borderRadius: 16,
    borderWidth: 1,
    padding: 5,
    gap: 3,
    marginBottom: 10,
  },
  dayCell: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 11,
    alignItems: 'center',
  },
  cellWeekday: {
    fontSize: 10,
    fontWeight: '600',
  },
  cellDayNum: {
    fontSize: 14.5,
    fontWeight: '800',
    marginTop: 1,
  },
  courseDot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 3,
    marginTop: 4,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 14,
    paddingBottom: 28,
  },
  emptyBox: {
    marginTop: 56,
    alignItems: 'center',
    paddingHorizontal: 28,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 4,
  },
  emptySub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
});
