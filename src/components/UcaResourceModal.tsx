import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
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
  const { width } = useWindowDimensions();
  const isDialog = width >= 640;
  const [localError, setLocalError] = useState<string | null>(null);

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
    height: '90%',
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  dialogSheet: {
    width: '100%',
    maxWidth: 620,
    height: '86%',
    maxHeight: 740,
    borderRadius: 22,
    paddingTop: 18,
    paddingHorizontal: 20,
    paddingBottom: 18,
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
