import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppTheme } from '../theme/theme';
import { UcaResourcePicker } from './UcaResourcePicker';

interface UcaResourceModalProps {
  visible: boolean;
  theme: AppTheme;
  selectedResourceIds: number[];
  isSyncing: boolean;
  onConfirm: (resourceIds: number[]) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}

export function UcaResourceModal({
  visible,
  theme,
  selectedResourceIds,
  isSyncing,
  onConfirm,
  onClose,
}: UcaResourceModalProps) {
  const [localError, setLocalError] = useState<string | null>(null);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={[styles.backdrop, { backgroundColor: theme.overlay }]}>
        <View style={[styles.sheet, { backgroundColor: theme.bg }]}>
          <View style={[styles.handle, { backgroundColor: theme.border }]} />
          <View style={styles.header}>
            <View style={styles.headerTextCol}>
              <Text style={[styles.title, { color: theme.textPrimary }]}>
                Ma formation (UCA)
              </Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                Parcourez les composantes ou recherchez vos groupes
              </Text>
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

          <UcaResourcePicker
            mode="modal"
            theme={theme}
            initialSelectedIds={selectedResourceIds}
            isSubmitting={isSyncing}
            errorMessage={localError}
            onConfirm={async (ids) => {
              setLocalError(null);
              const res = await onConfirm(ids);
              if (res.ok) {
                onClose();
              } else if (res.error) {
                setLocalError(res.error);
              }
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    height: '90%',
    paddingHorizontal: 16,
    paddingBottom: 20,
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
    marginBottom: 12,
  },
  headerTextCol: {
    flex: 1,
    paddingRight: 8,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
