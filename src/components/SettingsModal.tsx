import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CalendarViewMode,
  SourceMode,
  ThemePreference,
  UserPreferences,
} from '../data/storage';
import { AppTheme } from '../theme/theme';
import { formatSyncTimestamp } from '../utils/dateUtils';

interface SettingsModalProps {
  visible: boolean;
  theme: AppTheme;
  preferences: UserPreferences;
  sourceMode: SourceMode;
  sourceUrl: string;
  ucaResourceCount: number;
  lastSyncAtUtc: string | null;
  isSyncing: boolean;
  onSelectViewMode: (mode: CalendarViewMode) => void;
  onSelectTheme: (themePref: ThemePreference) => void;
  onToggleSaturday: (value: boolean) => void;
  onOpenUcaPicker: () => void;
  onImportUrl: (url: string) => Promise<{ ok: boolean; error?: string }>;
  onResetApp: () => Promise<void>;
  onClose: () => void;
}

const VIEW_OPTIONS: { id: CalendarViewMode; label: string; icon: string }[] = [
  { id: 'week', label: 'Semaine', icon: 'calendar-outline' },
  { id: 'day', label: 'Jour', icon: 'today-outline' },
  { id: 'upcoming', label: 'À venir', icon: 'list-outline' },
];

const THEME_OPTIONS: { id: ThemePreference; label: string; icon: string }[] = [
  { id: 'system', label: 'Appareil', icon: 'phone-portrait-outline' },
  { id: 'light', label: 'Clair', icon: 'sunny-outline' },
  { id: 'dark', label: 'Sombre', icon: 'moon-outline' },
];

export function SettingsModal({
  visible,
  theme,
  preferences,
  sourceMode,
  sourceUrl,
  ucaResourceCount,
  lastSyncAtUtc,
  isSyncing,
  onSelectViewMode,
  onSelectTheme,
  onToggleSaturday,
  onOpenUcaPicker,
  onImportUrl,
  onResetApp,
  onClose,
}: SettingsModalProps) {
  const { width } = useWindowDimensions();
  const isDialog = width >= 640;
  const [urlInput, setUrlInput] = useState(sourceMode === 'url' ? sourceUrl : '');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [urlSuccess, setUrlSuccess] = useState(false);

  useEffect(() => {
    if (visible) {
      setUrlInput(sourceMode === 'url' ? sourceUrl : '');
      setUrlError(null);
      setUrlSuccess(false);
    }
  }, [visible, sourceMode, sourceUrl]);

  const handleSaveUrl = async () => {
    setUrlError(null);
    setUrlSuccess(false);
    const res = await onImportUrl(urlInput);
    if (res.ok) {
      setUrlSuccess(true);
    } else if (res.error) {
      setUrlError(res.error);
    }
  };

  return (
    <Modal
      visible={visible}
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
            { backgroundColor: theme.bg },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          {!isDialog && (
            <View style={[styles.handle, { backgroundColor: theme.border }]} />
          )}

          {/* Header */}
          <View style={styles.header}>
            <Text style={[styles.title, { color: theme.textPrimary }]}>
              Paramètres
            </Text>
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
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.body}
          >
            {/* Section 1: Display mode */}
            <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
              Affichage
            </Text>
            <View
              style={[
                styles.card,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                },
              ]}
            >
              <View
                style={[
                  styles.segmentedRow,
                  { backgroundColor: theme.surfaceSubtle },
                ]}
              >
                {VIEW_OPTIONS.map((opt) => {
                  const active = preferences.viewMode === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => onSelectViewMode(opt.id)}
                      style={[
                        styles.segmentBtn,
                        active && { backgroundColor: theme.surface },
                      ]}
                    >
                      <Ionicons
                        name={opt.icon as keyof typeof Ionicons.glyphMap}
                        size={15}
                        color={active ? theme.accent : theme.textSecondary}
                      />
                      <Text
                        style={[
                          styles.segmentText,
                          {
                            color: active
                              ? theme.textPrimary
                              : theme.textSecondary,
                          },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View
                style={[styles.divider, { backgroundColor: theme.border }]}
              />

              <View style={styles.switchRow}>
                <View style={styles.switchTextCol}>
                  <Text
                    style={[styles.rowTitle, { color: theme.textPrimary }]}
                  >
                    Afficher le samedi
                  </Text>
                  <Text
                    style={[styles.rowSub, { color: theme.textSecondary }]}
                  >
                    Toujours inclure le samedi en vue semaine
                  </Text>
                </View>
                <Switch
                  value={preferences.showSaturday}
                  onValueChange={onToggleSaturday}
                  trackColor={{
                    false: theme.surfaceSubtle,
                    true: theme.accent,
                  }}
                  thumbColor="#FFFFFF"
                />
              </View>
            </View>

            {/* Section 2: Appearance */}
            <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
              Apparence
            </Text>
            <View
              style={[
                styles.card,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                },
              ]}
            >
              <View
                style={[
                  styles.segmentedRow,
                  { backgroundColor: theme.surfaceSubtle },
                ]}
              >
                {THEME_OPTIONS.map((opt) => {
                  const active = preferences.theme === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => onSelectTheme(opt.id)}
                      style={[
                        styles.segmentBtn,
                        active && { backgroundColor: theme.surface },
                      ]}
                    >
                      <Ionicons
                        name={opt.icon as keyof typeof Ionicons.glyphMap}
                        size={15}
                        color={active ? theme.accent : theme.textSecondary}
                      />
                      <Text
                        style={[
                          styles.segmentText,
                          {
                            color: active
                              ? theme.textPrimary
                              : theme.textSecondary,
                          },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Section 3: Official UCA Formation Picker */}
            <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
              Formation (UCA)
            </Text>
            <Pressable
              onPress={() => {
                onClose();
                setTimeout(onOpenUcaPicker, 180);
              }}
              style={[
                styles.card,
                styles.navRow,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                },
              ]}
            >
              <View style={styles.switchTextCol}>
                <Text
                  style={[styles.rowTitle, { color: theme.textPrimary }]}
                >
                  Choisir mes groupes
                </Text>
                <Text
                  style={[styles.rowSub, { color: theme.textSecondary }]}
                >
                  {ucaResourceCount > 0
                    ? `${ucaResourceCount} groupe(s) · Année universitaire complète`
                    : 'Parcourir les 33 composantes de l’UCA'}
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={theme.textMuted}
              />
            </Pressable>

            {/* Section 4: Custom Calendar URL (other universities / manual link) */}
            <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
              Autre lien calendrier (.ics)
            </Text>
            <View
              style={[
                styles.card,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                },
              ]}
            >
              <Text style={[styles.rowSub, { color: theme.textSecondary }]}>
                Dernière actualisation : {formatSyncTimestamp(lastSyncAtUtc)}
              </Text>

              <TextInput
                style={[
                  styles.urlInput,
                  {
                    backgroundColor: theme.bg,
                    borderColor: theme.border,
                    color: theme.textPrimary,
                  },
                ]}
                value={urlInput}
                onChangeText={(val) => {
                  setUrlInput(val);
                  setUrlSuccess(false);
                }}
                placeholder="https://…/export.ics"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
              />

              {urlError && (
                <Text style={[styles.feedbackText, { color: theme.danger }]}>
                  {urlError}
                </Text>
              )}
              {urlSuccess && (
                <Text style={[styles.feedbackText, { color: theme.success }]}>
                  Calendrier mis à jour avec succès.
                </Text>
              )}

              <Pressable
                style={[
                  styles.primaryBtn,
                  { backgroundColor: theme.accent },
                  (!urlInput.trim() || isSyncing) && styles.disabled,
                ]}
                disabled={!urlInput.trim() || isSyncing}
                onPress={handleSaveUrl}
              >
                {isSyncing ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>Importer ce lien</Text>
                )}
              </Pressable>
            </View>

            {/* Reset button to test fresh first-launch flow anytime */}
            <Pressable
              style={[
                styles.resetBtn,
                {
                  backgroundColor: theme.dangerSoft,
                },
              ]}
              onPress={async () => {
                onClose();
                await onResetApp();
              }}
            >
              <Ionicons name="trash-outline" size={16} color={theme.danger} />
              <Text style={[styles.resetBtnText, { color: theme.danger }]}>
                Réinitialiser l’application
              </Text>
            </Pressable>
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
    maxHeight: '88%',
    paddingHorizontal: 18,
    paddingBottom: 26,
  },
  dialogSheet: {
    width: '100%',
    maxWidth: 540,
    maxHeight: '86%',
    borderRadius: 22,
    paddingTop: 18,
    paddingHorizontal: 22,
    paddingBottom: 22,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    paddingBottom: 12,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 12,
    marginBottom: 8,
    marginLeft: 4,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  segmentedRow: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: 9,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '700',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 12,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  switchTextCol: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  rowSub: {
    fontSize: 12,
    marginTop: 2,
  },
  urlInput: {
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  feedbackText: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 8,
  },
  primaryBtn: {
    marginTop: 10,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.48,
  },
  resetBtn: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    paddingVertical: 12,
  },
  resetBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
});
