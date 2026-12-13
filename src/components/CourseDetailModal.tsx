import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CourseEvent } from '../core/types';
import { EventHighlightInfo } from '../state/ScheduleContext';
import { AppTheme } from '../theme/theme';
import { formatDayHeader, formatDuration } from '../utils/dateUtils';

interface CourseDetailModalProps {
  event: CourseEvent | null;
  highlight: EventHighlightInfo;
  theme: AppTheme;
  onClose: () => void;
}

export function CourseDetailModal({
  event,
  highlight,
  theme,
  onClose,
}: CourseDetailModalProps) {
  const { width } = useWindowDimensions();
  const isDialog = width >= 640;

  if (!event) return null;

  const palette = theme.courseTypes[event.type];

  return (
    <Modal
      visible={Boolean(event)}
      transparent
      animationType={isDialog ? 'fade' : 'slide'}
      onRequestClose={onClose}
    >
      <Pressable
        style={[
          styles.backdrop,
          isDialog && styles.backdropDialog,
          { backgroundColor: theme.overlay },
        ]}
        onPress={onClose}
      >
        <Pressable
          style={[
            styles.sheet,
            isDialog && [
              styles.dialogSheet,
              { borderColor: theme.border, borderWidth: 1 },
            ],
            { backgroundColor: theme.surface },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          {!isDialog && (
            <View style={[styles.handle, { backgroundColor: theme.border }]} />
          )}

          {/* Header badges & close */}
          <View style={styles.header}>
            <View style={styles.headerBadges}>
              <View
                style={[styles.typeBadge, { backgroundColor: palette.badgeBg }]}
              >
                <Text
                  style={[styles.typeBadgeText, { color: palette.badgeText }]}
                >
                  {event.rawType ?? palette.label}
                </Text>
              </View>

              {event.isAmenagementExamen && (
                <View
                  style={[
                    styles.statusBadge,
                    { backgroundColor: theme.dangerSoft },
                  ]}
                >
                  <Text
                    style={[styles.statusBadgeText, { color: theme.danger }]}
                  >
                    Aménagement examen
                  </Text>
                </View>
              )}

              {highlight.status === 'modified' && (
                <View
                  style={[
                    styles.statusBadge,
                    { backgroundColor: theme.warningSoft },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusBadgeText,
                      { color: theme.warningText },
                    ]}
                  >
                    Modifié
                  </Text>
                </View>
              )}

              {highlight.status === 'added' && (
                <View
                  style={[
                    styles.statusBadge,
                    { backgroundColor: theme.successSoft },
                  ]}
                >
                  <Text
                    style={[styles.statusBadgeText, { color: theme.success }]}
                  >
                    Nouveau
                  </Text>
                </View>
              )}
            </View>

            <Pressable
              onPress={onClose}
              style={[
                styles.closeBtn,
                { backgroundColor: theme.surfaceSubtle },
              ]}
            >
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Title */}
            <Text style={[styles.subject, { color: theme.textPrimary }]}>
              {event.subject}
            </Text>

            {/* Change callout if modified */}
            {highlight.status === 'modified' && highlight.diffEntry && (
              <View
                style={[
                  styles.diffBox,
                  {
                    backgroundColor: theme.warningSoft,
                  },
                ]}
              >
                <Text
                  style={[styles.diffTitle, { color: theme.warningText }]}
                >
                  Modifications récentes
                </Text>
                {highlight.diffEntry.changes.map((ch, idx) => (
                  <Text
                    key={idx}
                    style={[styles.diffLine, { color: theme.warningText }]}
                  >
                    {ch.label} : {ch.before} → {ch.after}
                  </Text>
                ))}
              </View>
            )}

            {/* Schedule */}
            <View
              style={[styles.section, { borderTopColor: theme.border }]}
            >
              <View style={styles.sectionHeader}>
                <Ionicons
                  name="time-outline"
                  size={15}
                  color={theme.accent}
                />
                <Text
                  style={[styles.sectionTitle, { color: theme.textSecondary }]}
                >
                  Horaire
                </Text>
              </View>
              <Text
                style={[styles.sectionValue, { color: theme.textPrimary }]}
              >
                {formatDayHeader(event.start.dateKey)}
              </Text>
              <Text
                style={[styles.sectionSub, { color: theme.textSecondary }]}
              >
                {event.start.timeLabel} – {event.end.timeLabel} ·{' '}
                {formatDuration(event.durationMinutes)}
              </Text>
            </View>

            {/* Rooms */}
            <View
              style={[styles.section, { borderTopColor: theme.border }]}
            >
              <View style={styles.sectionHeader}>
                <Ionicons
                  name="location-outline"
                  size={15}
                  color={theme.accent}
                />
                <Text
                  style={[styles.sectionTitle, { color: theme.textSecondary }]}
                >
                  {event.rooms.length > 1 ? 'Salles' : 'Salle'}
                </Text>
              </View>

              {event.rooms.length === 0 ? (
                <Text style={[styles.mutedValue, { color: theme.warning }]}>
                  Salle non précisée
                </Text>
              ) : (
                <View style={styles.roomsList}>
                  {event.rooms.map((room, idx) => (
                    <View
                      key={`${room.raw}-${idx}`}
                      style={[
                        styles.roomCard,
                        {
                          backgroundColor: theme.bg,
                          borderColor: theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.roomName,
                          {
                            color: room.isPending
                              ? theme.warning
                              : theme.textPrimary,
                          },
                        ]}
                      >
                        {room.name}
                      </Text>
                      {(room.building || room.features.length > 0) && (
                        <View style={styles.tagsRow}>
                          {room.building && (
                            <View
                              style={[
                                styles.tag,
                                { backgroundColor: theme.accentSoft },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.tagText,
                                  { color: theme.accent },
                                ]}
                              >
                                {room.building}
                              </Text>
                            </View>
                          )}
                          {room.features.map((feat) => (
                            <View
                              key={feat}
                              style={[
                                styles.tag,
                                { backgroundColor: theme.surfaceSubtle },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.tagText,
                                  { color: theme.textSecondary },
                                ]}
                              >
                                {feat}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* Teachers */}
            <View
              style={[styles.section, { borderTopColor: theme.border }]}
            >
              <View style={styles.sectionHeader}>
                <Ionicons
                  name="person-outline"
                  size={15}
                  color={theme.accent}
                />
                <Text
                  style={[styles.sectionTitle, { color: theme.textSecondary }]}
                >
                  {event.teachers.length > 1 ? 'Enseignants' : 'Enseignant'}
                </Text>
              </View>
              {event.teachers.length === 0 ? (
                <Text style={[styles.mutedValue, { color: theme.textMuted }]}>
                  Non renseigné
                </Text>
              ) : (
                <View style={styles.chipsWrap}>
                  {event.teachers.map((t) => (
                    <View
                      key={t}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: theme.bg,
                          borderColor: theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={[styles.chipText, { color: theme.textPrimary }]}
                      >
                        {t}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* Tools */}
            {event.tools.length > 0 && (
              <View
                style={[styles.section, { borderTopColor: theme.border }]}
              >
                <View style={styles.sectionHeader}>
                  <Ionicons
                    name="laptop-outline"
                    size={15}
                    color={theme.accent}
                  />
                  <Text
                    style={[
                      styles.sectionTitle,
                      { color: theme.textSecondary },
                    ]}
                  >
                    Outils
                  </Text>
                </View>
                <View style={styles.chipsWrap}>
                  {event.tools.map((tool) => (
                    <View
                      key={tool}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: theme.courseTypes.TP.badgeBg,
                          borderColor: 'transparent',
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: theme.courseTypes.TP.badgeText },
                        ]}
                      >
                        {tool}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Groups */}
            <View
              style={[styles.section, { borderTopColor: theme.border }]}
            >
              <View style={styles.sectionHeader}>
                <Ionicons
                  name="people-outline"
                  size={15}
                  color={theme.accent}
                />
                <Text
                  style={[styles.sectionTitle, { color: theme.textSecondary }]}
                >
                  Groupes concernés ({event.groups.length})
                </Text>
              </View>
              <View style={styles.chipsWrap}>
                {event.groups.map((g) => (
                  <View
                    key={g.canonicalKey}
                    style={[
                      styles.groupChip,
                      { backgroundColor: theme.accentSoft },
                    ]}
                  >
                    <Text
                      style={[styles.groupChipText, { color: theme.accent }]}
                    >
                      {g.label}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Clean Last Updated footer (no technical UID/ADE clutter) */}
            {event.updatedAtLabel && (
              <View
                style={[styles.footer, { borderTopColor: theme.border }]}
              >
                <Text style={[styles.footerText, { color: theme.textMuted }]}>
                  Dernière mise à jour : {event.updatedAtLabel}
                </Text>
              </View>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdropDialog: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  sheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    maxHeight: '86%',
    paddingBottom: 24,
  },
  dialogSheet: {
    width: '100%',
    maxWidth: 540,
    maxHeight: '84%',
    borderRadius: 22,
    paddingTop: 18,
    paddingBottom: 20,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 6,
  },
  headerBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    flex: 1,
  },
  typeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  typeBadgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    paddingHorizontal: 18,
  },
  bodyContent: {
    paddingBottom: 16,
  },
  subject: {
    fontSize: 21,
    fontWeight: '800',
    lineHeight: 27,
    letterSpacing: -0.3,
    marginTop: 4,
    marginBottom: 14,
  },
  diffBox: {
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    gap: 3,
  },
  diffTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    marginBottom: 2,
  },
  diffLine: {
    fontSize: 13,
    fontWeight: '500',
  },
  section: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
    paddingBottom: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 7,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.45,
  },
  sectionValue: {
    fontSize: 15,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  sectionSub: {
    fontSize: 14,
    marginTop: 2,
  },
  mutedValue: {
    fontSize: 14,
    fontWeight: '500',
  },
  roomsList: {
    gap: 8,
  },
  roomCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
  },
  roomName: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 6,
  },
  tagText: {
    fontSize: 11,
    fontWeight: '700',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5.5,
    borderRadius: 9,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  groupChip: {
    paddingHorizontal: 10,
    paddingVertical: 5.5,
    borderRadius: 9,
  },
  groupChipText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
  },
  footerText: {
    fontSize: 12,
    fontWeight: '500',
  },
});
