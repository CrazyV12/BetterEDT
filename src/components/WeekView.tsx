import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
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
  formatShortDayPill,
  formatWeekRangeLabel,
  getCurrentParisMinutes,
  getMondayOfWeek,
  getWeekDateKeys,
} from '../utils/dateUtils';
import {
  HorizontalAgendaPager,
  HorizontalAgendaPagerHandle,
} from './HorizontalAgendaPager';
import { PullToRefreshWrapper } from './PullToRefreshWrapper';

// Fits the entire university day (07:30 -> 20:00 = 12.5h) without vertical scrolling
const START_MINUTES = 7 * 60 + 30;
const END_MINUTES = 20 * 60;
const TOTAL_MINUTES = END_MINUTES - START_MINUTES;
const HOUR_MARKS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
const TIME_COL_WIDTH = 34;
const MAX_VISIBLE_LANES = 3;

interface PositionedBlock {
  key: string;
  event?: CourseEvent;
  overflowCount?: number;
  dayKey: string;
  top: number;
  height: number;
  lane: number;
  laneCount: number;
}

function layoutDayEvents(
  dayKey: string,
  dayEvents: CourseEvent[],
  gridHeight: number,
): PositionedBlock[] {
  if (dayEvents.length === 0 || gridHeight <= 0) return [];

  const pxPerMinute = gridHeight / TOTAL_MINUTES;
  const sorted =
    dayEvents.length > 1
      ? [...dayEvents].sort(
          (a, b) =>
            a.start.hour * 60 +
            a.start.minute -
            (b.start.hour * 60 + b.start.minute),
        )
      : dayEvents;

  const clusters: CourseEvent[][] = [];
  let currentCluster: CourseEvent[] = [];
  let clusterMaxEnd = -1;

  for (const ev of sorted) {
    const startMin = ev.start.hour * 60 + ev.start.minute;
    const endMin = ev.end.hour * 60 + ev.end.minute;
    if (currentCluster.length === 0 || startMin < clusterMaxEnd) {
      currentCluster.push(ev);
      clusterMaxEnd = Math.max(clusterMaxEnd, endMin);
    } else {
      clusters.push(currentCluster);
      currentCluster = [ev];
      clusterMaxEnd = endMin;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const result: PositionedBlock[] = [];
  for (let cIdx = 0; cIdx < clusters.length; cIdx += 1) {
    const cluster = clusters[cIdx]!;
    const laneEndTimes: number[] = [];
    const assigned: { event: CourseEvent; lane: number }[] = [];

    for (const ev of cluster) {
      const startMin = ev.start.hour * 60 + ev.start.minute;
      const endMin = ev.end.hour * 60 + ev.end.minute;
      let laneIndex = laneEndTimes.findIndex((end) => end <= startMin);
      if (laneIndex === -1) {
        laneIndex = laneEndTimes.length;
        laneEndTimes.push(endMin);
      } else {
        laneEndTimes[laneIndex] = endMin;
      }
      assigned.push({ event: ev, lane: laneIndex });
    }

    const rawLaneCount = Math.max(1, laneEndTimes.length);
    const laneCap = Math.min(rawLaneCount, MAX_VISIBLE_LANES);
    const visibleLimit =
      rawLaneCount <= MAX_VISIBLE_LANES ? rawLaneCount : MAX_VISIBLE_LANES - 1;

    for (const item of assigned) {
      if (item.lane >= visibleLimit) continue;
      const startMin = item.event.start.hour * 60 + item.event.start.minute;
      const endMin = item.event.end.hour * 60 + item.event.end.minute;
      const clampedStart = Math.max(START_MINUTES, startMin);
      const clampedEnd = Math.min(
        END_MINUTES,
        Math.max(clampedStart + 30, endMin),
      );

      result.push({
        key: item.event.uid,
        event: item.event,
        dayKey,
        top: (clampedStart - START_MINUTES) * pxPerMinute,
        height: Math.max(24, (clampedEnd - clampedStart) * pxPerMinute),
        lane: item.lane,
        laneCount: laneCap,
      });
    }

    if (rawLaneCount > MAX_VISIBLE_LANES) {
      const hiddenItems = assigned.filter((a) => a.lane >= visibleLimit);
      let minStart = Infinity;
      let maxEnd = -Infinity;
      for (const h of hiddenItems) {
        minStart = Math.min(
          minStart,
          h.event.start.hour * 60 + h.event.start.minute,
        );
        maxEnd = Math.max(maxEnd, h.event.end.hour * 60 + h.event.end.minute);
      }
      const clampedStart = Math.max(START_MINUTES, minStart);
      const clampedEnd = Math.min(
        END_MINUTES,
        Math.max(clampedStart + 35, maxEnd),
      );
      result.push({
        key: `overflow-${dayKey}-${cIdx}`,
        overflowCount: hiddenItems.length,
        dayKey,
        top: (clampedStart - START_MINUTES) * pxPerMinute,
        height: Math.max(26, (clampedEnd - clampedStart) * pxPerMinute),
        lane: visibleLimit,
        laneCount: MAX_VISIBLE_LANES,
      });
    }
  }

  return result;
}

interface WeekCardPageProps {
  anchorDateKey: string;
  todayDateKey: string;
  showSaturday: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  gridHeight: number;
  onMeasureGridHeight?: (height: number) => void;
  eventsByDate: Map<string, CourseEvent[]>;
  getEventHighlight: (event: CourseEvent) => EventHighlightInfo;
  onSelectEvent: (event: CourseEvent) => void;
  onOpenDay?: (dateKey: string) => void;
  theme: AppTheme;
}

const WeekCardPage = React.memo(function WeekCardPage({
  anchorDateKey,
  todayDateKey,
  showSaturday,
  isTablet,
  isDesktop,
  gridHeight,
  onMeasureGridHeight,
  eventsByDate,
  getEventHighlight,
  onSelectEvent,
  onOpenDay,
  theme,
}: WeekCardPageProps) {
  const timeColWidth = isDesktop ? 44 : TIME_COL_WIDTH;
  const saturdayKey = useMemo(
    () => addDaysToDateKey(getMondayOfWeek(anchorDateKey), 5),
    [anchorDateKey],
  );

  const visibleDays = useMemo(() => {
    const hasSaturdayCourse = (eventsByDate.get(saturdayKey)?.length ?? 0) > 0;
    return getWeekDateKeys(
      anchorDateKey,
      showSaturday || hasSaturdayCourse ? 6 : 5,
    );
  }, [anchorDateKey, eventsByDate, saturdayKey, showSaturday]);

  const blocksByDay = useMemo(() => {
    const positioned = new Map<string, PositionedBlock[]>();
    for (const dayKey of visibleDays) {
      const dayEvents = eventsByDate.get(dayKey) ?? [];
      positioned.set(dayKey, layoutDayEvents(dayKey, dayEvents, gridHeight));
    }
    return positioned;
  }, [eventsByDate, gridHeight, visibleDays]);

  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => {
      if (!onMeasureGridHeight) return;
      const h = e.nativeEvent.layout.height;
      if (h > 0) onMeasureGridHeight(h);
    },
    [onMeasureGridHeight],
  );

  const pxPerMinute = gridHeight > 0 ? gridHeight / TOTAL_MINUTES : 0;
  const nowMinutes = getCurrentParisMinutes();
  const nowTop =
    gridHeight > 0 && nowMinutes >= START_MINUTES && nowMinutes <= END_MINUTES
      ? (nowMinutes - START_MINUTES) * pxPerMinute
      : null;

  return (
    <View style={[styles.pagePadding, { paddingHorizontal: isTablet ? 20 : 8 }]}>
      <View
        style={[
          styles.calendarCard,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
          },
        ]}
      >
        {/* Day headers: accent pill ONLY marks real todayDateKey */}
        <View
          style={[styles.daysHeaderRow, { borderBottomColor: theme.border }]}
        >
          <View style={{ width: timeColWidth }} />
          {visibleDays.map((dayKey) => {
            const pill = formatShortDayPill(dayKey);
            const isTodayCol = dayKey === todayDateKey;
            return (
              <View key={dayKey} style={styles.dayHeaderCell}>
                <Pressable
                  onPress={() => onOpenDay?.(dayKey)}
                  style={({ pressed }) => [
                    styles.dayPill,
                    isTodayCol && { backgroundColor: theme.accent },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayWeekday,
                      isDesktop && { fontSize: 11 },
                      {
                        color: isTodayCol
                          ? theme.accentOnSolid
                          : theme.textMuted,
                      },
                    ]}
                  >
                    {pill.weekday}
                  </Text>
                  <Text
                    style={[
                      styles.dayNum,
                      isDesktop && { fontSize: 15 },
                      {
                        color: isTodayCol
                          ? theme.accentOnSolid
                          : theme.textPrimary,
                      },
                    ]}
                  >
                    {pill.dayNum}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>

        {/* Auto-fitted full-day time grid (no vertical scroll) */}
        <View style={styles.gridBody} onLayout={handleLayout}>
          <View style={[styles.timeAxis, { width: timeColWidth }]}>
            {gridHeight > 0 &&
              HOUR_MARKS.map((h) => {
                const y = (h * 60 - START_MINUTES) * pxPerMinute;
                return (
                  <Text
                    key={h}
                    style={[
                      styles.hourText,
                      isDesktop && { fontSize: 11, right: 8 },
                      { top: y - 6, color: theme.textMuted },
                    ]}
                  >
                    {`${h}h`}
                  </Text>
                );
              })}
          </View>

          <View style={styles.columnsArea}>
            {gridHeight > 0 &&
              HOUR_MARKS.map((h) => {
                const y = (h * 60 - START_MINUTES) * pxPerMinute;
                return (
                  <View
                    key={`h-${h}`}
                    style={[
                      styles.hourLine,
                      { top: y, backgroundColor: theme.gridLine },
                    ]}
                  />
                );
              })}

            {visibleDays.map((dayKey) => {
              const items = blocksByDay.get(dayKey) ?? [];
              const isTodayCol = dayKey === todayDateKey;

              return (
                <View
                  key={dayKey}
                  style={[
                    styles.dayColumn,
                    { borderLeftColor: theme.gridLine },
                    isTodayCol && { backgroundColor: theme.todayTint },
                  ]}
                >
                  {isTodayCol && nowTop !== null && (
                    <View
                      pointerEvents="none"
                      style={[
                        styles.nowLine,
                        { top: nowTop, backgroundColor: theme.nowLine },
                      ]}
                    />
                  )}

                  {items.map((item) => {
                    const widthPct = 100 / item.laneCount;
                    const leftPct = item.lane * widthPct;

                    if (item.overflowCount && !item.event) {
                      return (
                        <Pressable
                          key={item.key}
                          onPress={() => onOpenDay?.(item.dayKey)}
                          style={[
                            styles.overflowBlock,
                            {
                              top: item.top + 1,
                              height: item.height - 2,
                              left: `${leftPct}%`,
                              width: `${widthPct}%`,
                              backgroundColor: theme.surfaceSubtle,
                              borderColor: theme.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.overflowText,
                              { color: theme.accent },
                            ]}
                          >
                            +{item.overflowCount}
                          </Text>
                        </Pressable>
                      );
                    }

                    const ev = item.event!;
                    const palette = theme.courseTypes[ev.type];
                    const highlight = getEventHighlight(ev);
                    const isChanged =
                      highlight.status === 'modified' ||
                      highlight.status === 'added';
                    const compact = item.height < 46;

                    return (
                      <Pressable
                        key={item.key}
                        onPress={() => onSelectEvent(ev)}
                        style={({ pressed }) => [
                          styles.eventBlock,
                          {
                            top: item.top + 1,
                            height: Math.max(22, item.height - 2),
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                            backgroundColor: palette.surface,
                            borderLeftColor: palette.accent,
                          },
                          isChanged && {
                            borderWidth: 1,
                            borderColor: theme.warning,
                            borderLeftWidth: 3,
                          },
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.blockTime,
                            isDesktop && { fontSize: 10 },
                            { color: palette.badgeText },
                          ]}
                          numberOfLines={1}
                        >
                          {isChanged ? '• ' : ''}
                          {ev.start.timeLabel}
                        </Text>
                        <Text
                          style={[
                            styles.blockSubject,
                            {
                              color: theme.textPrimary,
                              fontSize: isDesktop ? 12.5 : isTablet ? 11.5 : 10,
                              lineHeight: isDesktop ? 15 : 12.5,
                            },
                          ]}
                          numberOfLines={
                            compact ? 1 : item.height > 78 ? 3 : 2
                          }
                        >
                          {ev.subject}
                        </Text>
                        {!compact && ev.rooms[0] && (
                          <Text
                            style={[
                              styles.blockRoom,
                              isDesktop && { fontSize: 10 },
                              { color: theme.textSecondary },
                            ]}
                            numberOfLines={1}
                          >
                            {ev.rooms[0].name}
                          </Text>
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              );
            })}
          </View>
        </View>
      </View>
    </View>
  );
});

interface WeekViewProps {
  weekAnchorDateKey: string;
  todayDateKey: string;
  showSaturday: boolean;
  onChangeWeekAnchor: (dateKey: string) => void;
  onOpenDay?: (dateKey: string) => void;
  eventsByDate: Map<string, CourseEvent[]>;
  getEventHighlight: (event: CourseEvent) => EventHighlightInfo;
  onSelectEvent: (event: CourseEvent) => void;
  isRefreshing: boolean;
  onRefresh: () => void;
  theme: AppTheme;
}

export function WeekView({
  weekAnchorDateKey,
  todayDateKey,
  showSaturday,
  onChangeWeekAnchor,
  onOpenDay,
  eventsByDate,
  getEventHighlight,
  onSelectEvent,
  isRefreshing,
  onRefresh,
  theme,
}: WeekViewProps) {
  const { width } = useWindowDimensions();
  const isTablet = width >= 720;
  const isDesktop = width >= 1024;
  const pagerRef = useRef<HorizontalAgendaPagerHandle>(null);
  const [gridHeight, setGridHeight] = useState(0);

  const weekMondayKey = useMemo(
    () => getMondayOfWeek(weekAnchorDateKey),
    [weekAnchorDateKey],
  );

  const handleMeasureGridHeight = useCallback((h: number) => {
    setGridHeight((prev) => (Math.abs(h - prev) > 1 ? h : prev));
  }, []);

  const handleNavigate = useCallback(
    (delta: -1 | 1) => {
      onChangeWeekAnchor(addDaysToDateKey(weekAnchorDateKey, delta * 7));
    },
    [onChangeWeekAnchor, weekAnchorDateKey],
  );

  const renderPage = useCallback(
    (targetMondayKey: string) => (
      <WeekCardPage
        anchorDateKey={targetMondayKey}
        todayDateKey={todayDateKey}
        showSaturday={showSaturday}
        isTablet={isTablet}
        isDesktop={isDesktop}
        gridHeight={gridHeight}
        onMeasureGridHeight={handleMeasureGridHeight}
        eventsByDate={eventsByDate}
        getEventHighlight={getEventHighlight}
        onSelectEvent={onSelectEvent}
        onOpenDay={onOpenDay}
        theme={theme}
      />
    ),
    [
      eventsByDate,
      getEventHighlight,
      gridHeight,
      handleMeasureGridHeight,
      isDesktop,
      isTablet,
      onOpenDay,
      onSelectEvent,
      showSaturday,
      theme,
      todayDateKey,
    ],
  );

  return (
    <PullToRefreshWrapper
      theme={theme}
      isRefreshing={isRefreshing}
      onRefresh={onRefresh}
    >
      <View style={styles.container}>
        {/* Stationary week navigation bar (stays fixed while agenda slides!) */}
        <View
          style={[
            styles.weekNavRow,
            { paddingHorizontal: isTablet ? 26 : 14 },
          ]}
        >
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

          <Text style={[styles.weekRangeText, { color: theme.textSecondary }]}>
            {formatWeekRangeLabel(weekAnchorDateKey)}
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

        {/* ONLY the agenda card slides smoothly 1:1 with the finger */}
        <HorizontalAgendaPager
          ref={pagerRef}
          currentDateKey={weekMondayKey}
          stepDays={7}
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
    paddingBottom: 10,
  },
  weekNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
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
  weekRangeText: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  pagePadding: {
    flex: 1,
  },
  calendarCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  daysHeaderRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    paddingVertical: 6,
  },
  dayHeaderCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayPill: {
    minWidth: 38,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: 11,
    alignItems: 'center',
  },
  dayWeekday: {
    fontSize: 10,
    fontWeight: '600',
  },
  dayNum: {
    fontSize: 14,
    fontWeight: '800',
    marginTop: 1,
  },
  gridBody: {
    flex: 1,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  timeAxis: {
    position: 'relative',
  },
  hourText: {
    position: 'absolute',
    right: 5,
    fontSize: 9.5,
    fontWeight: '600',
  },
  columnsArea: {
    flex: 1,
    flexDirection: 'row',
    position: 'relative',
  },
  hourLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
  },
  dayColumn: {
    flex: 1,
    borderLeftWidth: StyleSheet.hairlineWidth,
    position: 'relative',
  },
  nowLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1.8,
    zIndex: 10,
  },
  eventBlock: {
    position: 'absolute',
    borderLeftWidth: 3,
    borderRadius: 7,
    paddingHorizontal: 4,
    paddingVertical: 2.5,
    overflow: 'hidden',
  },
  blockTime: {
    fontSize: 8.5,
    fontWeight: '700',
  },
  blockSubject: {
    fontWeight: '700',
    lineHeight: 12.5,
    marginTop: 1,
  },
  blockRoom: {
    fontSize: 8.5,
    fontWeight: '500',
    marginTop: 1.5,
  },
  overflowBlock: {
    position: 'absolute',
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overflowText: {
    fontSize: 10,
    fontWeight: '800',
  },
});
