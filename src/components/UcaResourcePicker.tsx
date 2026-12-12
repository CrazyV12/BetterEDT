import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  getUcaBreadcrumb,
  getUcaChildren,
  getUcaNodeById,
  searchUcaCatalog,
  UcaCatalogNode,
  UcaSearchResult,
} from '../core/uca/ucaCatalog';
import { MAX_UCA_RESOURCES } from '../core/uca/ucaUrlBuilder';
import { AppTheme } from '../theme/theme';

interface UcaResourcePickerProps {
  mode: 'onboarding' | 'modal';
  theme: AppTheme;
  initialSelectedIds: number[];
  isSubmitting: boolean;
  errorMessage?: string | null;
  onConfirm: (resourceIds: number[]) => Promise<void>;
  onUseOfflineDemo?: () => Promise<void>;
}

export function UcaResourcePicker({
  mode,
  theme,
  initialSelectedIds,
  isSubmitting,
  errorMessage,
  onConfirm,
  onUseOfflineDemo,
}: UcaResourcePickerProps) {
  const [query, setQuery] = useState('');
  const [currentParentId, setCurrentParentId] = useState<number>(0);
  const [selectedIds, setSelectedIds] = useState<number[]>(initialSelectedIds);

  useEffect(() => {
    setSelectedIds(initialSelectedIds);
  }, [initialSelectedIds]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const isSearching = query.trim().length > 0;

  const currentChildren = useMemo<UcaCatalogNode[]>(
    () => (isSearching ? [] : getUcaChildren(currentParentId)),
    [currentParentId, isSearching],
  );

  const breadcrumb = useMemo<UcaCatalogNode[]>(
    () => (currentParentId === 0 ? [] : getUcaBreadcrumb(currentParentId)),
    [currentParentId],
  );

  const searchResults = useMemo<UcaSearchResult[]>(
    () => (isSearching ? searchUcaCatalog(query, 70) : []),
    [isSearching, query],
  );

  const toggleId = useCallback((id: number) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= MAX_UCA_RESOURCES) {
        return prev;
      }
      return [...prev, id];
    });
  }, []);

  const handleBack = () => {
    if (breadcrumb.length <= 1) {
      setCurrentParentId(0);
    } else {
      setCurrentParentId(breadcrumb[breadcrumb.length - 2]!.id);
    }
  };

  const renderTreeItem = useCallback(
    ({ item }: { item: UcaCatalogNode }) => {
      const checked = selectedSet.has(item.id);
      const canOpen = item.hasChildren;
      const canSelect = item.selectable;

      return (
        <View
          style={[
            styles.row,
            {
              backgroundColor: checked ? theme.accentSoft : theme.surface,
              borderColor: checked ? theme.accent : theme.border,
            },
          ]}
        >
          {canSelect && (
            <Pressable
              onPress={() => toggleId(item.id)}
              style={styles.checkboxHit}
              hitSlop={6}
            >
              <Ionicons
                name={checked ? 'checkbox' : 'square-outline'}
                size={21}
                color={checked ? theme.accent : theme.textMuted}
              />
            </Pressable>
          )}

          <Pressable
            style={styles.rowMainHit}
            onPress={() => {
              if (canOpen) {
                setCurrentParentId(item.id);
              } else if (canSelect) {
                toggleId(item.id);
              }
            }}
          >
            {!canSelect && (
              <View
                style={[
                  styles.folderBadge,
                  { backgroundColor: theme.surfaceSubtle },
                ]}
              >
                <Ionicons
                  name="folder-outline"
                  size={16}
                  color={theme.accent}
                />
              </View>
            )}

            <View style={styles.rowTextCol}>
              <Text
                style={[
                  styles.rowTitle,
                  { color: checked ? theme.accent : theme.textPrimary },
                ]}
                numberOfLines={2}
              >
                {item.label}
              </Text>
              {canOpen && (
                <Text
                  style={[styles.rowSub, { color: theme.textSecondary }]}
                >
                  {item.childCount} élément{item.childCount > 1 ? 's' : ''}
                </Text>
              )}
            </View>

            {canOpen && (
              <Ionicons
                name="chevron-forward"
                size={17}
                color={theme.textMuted}
              />
            )}
          </Pressable>
        </View>
      );
    },
    [selectedSet, theme, toggleId],
  );

  const renderSearchItem = useCallback(
    ({ item }: { item: UcaSearchResult }) => {
      const checked = selectedSet.has(item.node.id);
      return (
        <Pressable
          style={[
            styles.row,
            styles.searchRow,
            {
              backgroundColor: checked ? theme.accentSoft : theme.surface,
              borderColor: checked ? theme.accent : theme.border,
            },
          ]}
          onPress={() => toggleId(item.node.id)}
        >
          <Ionicons
            name={checked ? 'checkbox' : 'square-outline'}
            size={21}
            color={checked ? theme.accent : theme.textMuted}
          />
          <View style={styles.rowTextCol}>
            <Text
              style={[
                styles.rowTitle,
                { color: checked ? theme.accent : theme.textPrimary },
              ]}
              numberOfLines={2}
            >
              {item.node.label}
            </Text>
            {item.pathLabel.length > 0 && (
              <Text
                style={[styles.rowSub, { color: theme.textSecondary }]}
                numberOfLines={2}
              >
                {item.pathLabel}
              </Text>
            )}
          </View>
        </Pressable>
      );
    },
    [selectedSet, theme, toggleId],
  );

  return (
    <View style={styles.container}>
      {mode === 'onboarding' && (
        <View style={styles.welcomeHeader}>
          <View style={styles.welcomeTitleRow}>
            <Image
              source={require('../../assets/splash-icon.png')}
              style={styles.welcomeLogo}
              accessibilityLabel="Logo BetterEDT"
            />
            <View style={styles.welcomeTitleText}>
              <Text style={[styles.welcomeTitle, { color: theme.textPrimary }]}>
                BetterEDT
              </Text>
              <Text style={[styles.welcomeSub, { color: theme.textSecondary }]}>
                Sélectionnez vos groupes de l’Université Clermont Auvergne pour
                synchroniser vos cours.
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* Search bar */}
      <View
        style={[
          styles.searchBox,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Ionicons name="search" size={16} color={theme.textMuted} />
        <TextInput
          style={[styles.searchInput, { color: theme.textPrimary }]}
          value={query}
          onChangeText={setQuery}
          placeholder="Rechercher (ex : Prép ISIMA 2, L2 gA, Droit…)"
          placeholderTextColor={theme.textMuted}
          autoCorrect={false}
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery('')} hitSlop={8}>
            <Ionicons name="close-circle" size={17} color={theme.textMuted} />
          </Pressable>
        )}
      </View>

      {/* Pinned selected chips */}
      {selectedIds.length > 0 && (
        <View style={styles.chipsWrapper}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.chipsRow}
          >
            {selectedIds.map((id) => {
              const node = getUcaNodeById(id);
              const label = node?.label ?? `Groupe #${id}`;
              return (
                <Pressable
                  key={id}
                  style={[styles.chip, { backgroundColor: theme.accent }]}
                  onPress={() => toggleId(id)}
                >
                  <Text style={styles.chipText} numberOfLines={1}>
                    {label}
                  </Text>
                  <Ionicons name="close-circle" size={14} color="#FFFFFF" />
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* Breadcrumb bar when browsing tree */}
      {!isSearching && breadcrumb.length > 0 && (
        <View
          style={[
            styles.breadcrumbBar,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Pressable
            onPress={handleBack}
            style={styles.backBtn}
            hitSlop={8}
          >
            <Ionicons name="arrow-back" size={16} color={theme.accent} />
            <Text style={[styles.backBtnText, { color: theme.accent }]}>
              Retour
            </Text>
          </Pressable>
          <Text
            style={[styles.breadcrumbText, { color: theme.textSecondary }]}
            numberOfLines={1}
          >
            {breadcrumb.map((b) => b.label).join(' › ')}
          </Text>
        </View>
      )}

      {/* Limit warning when max resources reached */}
      {selectedIds.length >= MAX_UCA_RESOURCES && (
        <View
          style={[styles.errorBox, { backgroundColor: theme.warningSoft }]}
        >
          <Text style={[styles.errorText, { color: theme.warningText }]}>
            Limite atteinte ({MAX_UCA_RESOURCES} groupes maximum).
          </Text>
        </View>
      )}

      {/* Error banner */}
      {errorMessage && (
        <View
          style={[styles.errorBox, { backgroundColor: theme.dangerSoft }]}
        >
          <Text style={[styles.errorText, { color: theme.danger }]}>
            {errorMessage}
          </Text>
        </View>
      )}

      {/* Main list: Search results OR Folder children */}
      {isSearching ? (
        <FlatList
          data={searchResults}
          keyExtractor={(item) => String(item.node.id)}
          renderItem={renderSearchItem}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          removeClippedSubviews
          initialNumToRender={18}
          maxToRenderPerBatch={16}
          windowSize={7}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={[styles.emptyText, { color: theme.textMuted }]}>
                Aucun groupe trouvé pour « {query.trim()} ».
              </Text>
            </View>
          }
        />
      ) : (
        <FlatList
          data={currentChildren}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderTreeItem}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          removeClippedSubviews
          initialNumToRender={20}
          maxToRenderPerBatch={16}
          windowSize={7}
        />
      )}

      {/* Footer CTA */}
      <View style={[styles.footer, { borderTopColor: theme.border }]}>
        <Pressable
          style={[
            styles.confirmBtn,
            { backgroundColor: theme.accent },
            (selectedIds.length === 0 || isSubmitting) && styles.disabled,
          ]}
          disabled={selectedIds.length === 0 || isSubmitting}
          onPress={() => onConfirm(selectedIds)}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text style={styles.confirmBtnText}>
              {selectedIds.length === 0
                ? 'Sélectionnez au moins un groupe'
                : `Afficher mon emploi du temps (${selectedIds.length})`}
            </Text>
          )}
        </Pressable>

        {mode === 'onboarding' && onUseOfflineDemo && (
          <Pressable
            onPress={onUseOfflineDemo}
            disabled={isSubmitting}
            style={styles.offlineLinkBtn}
          >
            <Text style={[styles.offlineLinkText, { color: theme.textMuted }]}>
              Continuer avec l’aperçu hors-ligne
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  welcomeHeader: {
    marginBottom: 14,
  },
  welcomeTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  welcomeLogo: {
    width: 52,
    height: 52,
  },
  welcomeTitleText: {
    flex: 1,
  },
  welcomeTitle: {
    fontSize: 23,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  welcomeSub: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    padding: 0,
  },
  chipsWrapper: {
    marginBottom: 8,
  },
  chipsRow: {
    gap: 6,
    paddingVertical: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: 220,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  chipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
    flexShrink: 1,
  },
  breadcrumbBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8,
    marginBottom: 8,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  breadcrumbText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'right',
  },
  errorBox: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 7,
    overflow: 'hidden',
  },
  searchRow: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 10,
  },
  checkboxHit: {
    paddingLeft: 12,
    paddingVertical: 12,
    paddingRight: 4,
  },
  rowMainHit: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  folderBadge: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTextCol: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 18.5,
  },
  rowSub: {
    fontSize: 11.5,
    marginTop: 2,
    lineHeight: 15,
  },
  emptyBox: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
  },
  footer: {
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  confirmBtn: {
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.48,
  },
  offlineLinkBtn: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 2,
  },
  offlineLinkText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
});
