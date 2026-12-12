import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CourseEvent } from '../core/types';
import { EventHighlightInfo } from '../state/ScheduleContext';
import { AppTheme } from '../theme/theme';
import { formatDuration } from '../utils/dateUtils';

interface CourseCardProps {
  event: CourseEvent;
  highlight: EventHighlightInfo;
  theme: AppTheme;
  onPress: (event: CourseEvent) => void;
}

export const CourseCard = React.memo(function CourseCard({
  event,
  highlight,
  theme,
  onPress,
}: CourseCardProps) {
  const palette = theme.courseTypes[event.type];
  const badgeText = event.rawType ?? palette.label;

  const roomsDisplay =
    event.rooms.length > 0
      ? event.rooms.map((r) => r.name).join(' · ')
      : 'Salle non précisée';

  const hasPendingRoom =
    event.rooms.length === 0 || event.rooms.some((r) => r.isPending);

  const isChanged =
    highlight.status === 'modified' || highlight.status === 'added';

  return (
    <Pressable
      onPress={() => onPress(event)}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.surface,
          borderColor: isChanged ? theme.warning : theme.border,
        },
        pressed && styles.cardPressed,
      ]}
    >
      {/* Left accent pill */}
      <View style={[styles.accentBar, { backgroundColor: palette.accent }]} />

      <View style={styles.inner}>
        {/* Top row: time + type badge */}
        <View style={styles.topRow}>
          <Text style={[styles.timeText, { color: theme.textPrimary }]}>
            {event.start.timeLabel} – {event.end.timeLabel}
            <Text style={[styles.durationText, { color: theme.textMuted }]}>
              {'  '}
              {formatDuration(event.durationMinutes)}
            </Text>
          </Text>

          <View style={styles.badgesRow}>
            {highlight.status === 'modified' && (
              <View
                style={[styles.pill, { backgroundColor: theme.warningSoft }]}
              >
                <Text style={[styles.pillText, { color: theme.warningText }]}>
                  Modifié
                </Text>
              </View>
            )}
            {highlight.status === 'added' && (
              <View
                style={[styles.pill, { backgroundColor: theme.successSoft }]}
              >
                <Text style={[styles.pillText, { color: theme.success }]}>
                  Nouveau
                </Text>
              </View>
            )}
            <View style={[styles.pill, { backgroundColor: palette.badgeBg }]}>
              <Text style={[styles.pillText, { color: palette.badgeText }]}>
                {badgeText}
              </Text>
            </View>
          </View>
        </View>

        {/* Subject */}
        <Text
          style={[styles.subject, { color: theme.textPrimary }]}
          numberOfLines={2}
        >
          {event.subject}
        </Text>

        {event.isAmenagementExamen && (
          <Text style={[styles.amenagement, { color: theme.danger }]}>
            Aménagement examen
          </Text>
        )}

        {/* Inline diff preview when modified */}
        {highlight.status === 'modified' && highlight.diffEntry && (
          <View
            style={[
              styles.diffStrip,
              {
                backgroundColor: theme.warningSoft,
              },
            ]}
          >
            {highlight.diffEntry.changes.slice(0, 2).map((ch, idx) => (
              <Text
                key={idx}
                style={[styles.diffStripText, { color: theme.warningText }]}
                numberOfLines={1}
              >
                {ch.label} : {ch.before} → {ch.after}
              </Text>
            ))}
          </View>
        )}

        {/* Compact meta row: room + teacher */}
        <View style={styles.metaRow}>
          <View style={styles.metaItem}>
            <Ionicons
              name="location-outline"
              size={13}
              color={hasPendingRoom ? theme.warning : theme.textMuted}
            />
            <Text
              style={[
                styles.metaText,
                { color: hasPendingRoom ? theme.warning : theme.textSecondary },
              ]}
              numberOfLines={1}
            >
              {roomsDisplay}
            </Text>
          </View>

          {event.teachers.length > 0 && (
            <View style={styles.metaItem}>
              <Ionicons
                name="person-outline"
                size={13}
                color={theme.textMuted}
              />
              <Text
                style={[styles.metaText, { color: theme.textSecondary }]}
                numberOfLines={1}
              >
                {event.teachers[0]}
                {event.teachers.length > 1
                  ? ` +${event.teachers.length - 1}`
                  : ''}
              </Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 10,
    overflow: 'hidden',
  },
  cardPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.992 }],
  },
  accentBar: {
    width: 4,
  },
  inner: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 5,
  },
  timeText: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  durationText: {
    fontSize: 12,
    fontWeight: '500',
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 7,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  subject: {
    fontSize: 15.5,
    fontWeight: '700',
    lineHeight: 20,
    marginBottom: 6,
  },
  amenagement: {
    fontSize: 11.5,
    fontWeight: '600',
    marginBottom: 6,
  },
  diffStrip: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 6,
  },
  diffStripText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
  },
  metaText: {
    fontSize: 12.5,
    fontWeight: '500',
    flexShrink: 1,
  },
});
