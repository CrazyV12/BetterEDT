import React, { useCallback, useMemo, useRef } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  SectionList,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CourseEvent } from '../core/types';
import { EventHighlightInfo } from '../state/ScheduleContext';
import { AppTheme } from '../theme/theme';
import { formatRelativeDayTitle } from '../utils/dateUtils';
import { CourseCard } from './CourseCard';
import { PullToRefreshWrapper } from './PullToRefreshWrapper';

interface UpcomingViewProps {
  todayDateKey: string;
  events: CourseEvent[];
  getEventHighlight: (event: CourseEvent) => EventHighlightInfo;
  onSelectEvent: (event: CourseEvent) => void;
  isRefreshing: boolean;
  onRefresh: () => void;
  theme: AppTheme;
}

interface DaySection {
  dateKey: string;
  title: string;
  data: CourseEvent[];
}

export function UpcomingView({
  todayDateKey,
  events,
  getEventHighlight,
  onSelectEvent,
  isRefreshing,
  onRefresh,
  theme,
}: UpcomingViewProps) {
  const { width } = useWindowDimensions();
  const isTablet = width >= 720;
  const atScrollTopRef = useRef(true);

  const sections = useMemo<DaySection[]>(() => {
    const nowMs = Date.now();
    // Include any event that has not finished yet (or starts today or later)
    const upcoming = events.filter(
      (ev) =>
        Date.parse(ev.end.isoUtc) >= nowMs || ev.start.dateKey >= todayDateKey,
    );

    const byDate = new Map<string, CourseEvent[]>();
    for (const ev of upcoming) {
      const bucket = byDate.get(ev.start.dateKey) ?? [];
      bucket.push(ev);
      byDate.set(ev.start.dateKey, bucket);
    }

    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dateKey, data]) => ({
        dateKey,
        title: formatRelativeDayTitle(dateKey, todayDateKey),
        data,
      }));
  }, [events, todayDateKey]);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      atScrollTopRef.current = e.nativeEvent.contentOffset.y <= 2;
    },
    [],
  );

  return (
    <PullToRefreshWrapper
      theme={theme}
      isRefreshing={isRefreshing}
      onRefresh={onRefresh}
      enabledRef={atScrollTopRef}
    >
      <View style={[styles.container, isTablet && styles.tabletCentered]}>
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.uid}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          removeClippedSubviews
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={5}
          stickySectionHeadersEnabled={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          renderSectionHeader={({ section }) => (
            <View style={styles.sectionHeader}>
              <Text
                style={[styles.sectionTitle, { color: theme.textSecondary }]}
              >
                {section.title}
              </Text>
              <Text style={[styles.sectionCount, { color: theme.textMuted }]}>
                {section.data.length} cours
              </Text>
            </View>
          )}
          renderItem={({ item }) => (
            <CourseCard
              event={item}
              highlight={getEventHighlight(item)}
              theme={theme}
              onPress={onSelectEvent}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons
                name="checkmark-circle-outline"
                size={38}
                color={theme.textMuted}
              />
              <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
                Aucun cours à venir
              </Text>
              <Text style={[styles.emptySub, { color: theme.textSecondary }]}>
                Tirez vers le bas pour vérifier si de nouveaux créneaux ont été
                publiés.
              </Text>
            </View>
          }
        />
      </View>
    </PullToRefreshWrapper>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 14,
  },
  tabletCentered: {
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  listContent: {
    paddingBottom: 32,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    paddingBottom: 8,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'capitalize',
    letterSpacing: 0.1,
  },
  sectionCount: {
    fontSize: 12,
    fontWeight: '600',
  },
  emptyBox: {
    marginTop: 64,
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
