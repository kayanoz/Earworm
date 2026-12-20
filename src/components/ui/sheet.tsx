import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';
import { useColors } from '@/hooks/use-theme';

interface Props {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
}

/** A simple, accessible bottom sheet. */
export function Sheet({ visible, onClose, title, subtitle, children }: Props) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {/* Edge-to-edge modals aren't resized for the keyboard, so lift the sheet above it ourselves. */}
      <KeyboardAvoidingView behavior="padding" style={styles.root}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }]} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, { backgroundColor: c.elevated, paddingBottom: insets.bottom + Spacing.lg }]}>
          <View style={[styles.grabber, { backgroundColor: c.border }]} />
          {title ? (
            <View style={styles.header}>
              <Text variant="title">{title}</Text>
              {subtitle ? (
                <Text variant="callout" color="textSecondary" style={{ marginTop: 2 }}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
          ) : null}
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled" style={{ maxHeight: 520 }} contentContainerStyle={{ paddingHorizontal: Spacing.lg }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function SheetRow({
  icon,
  label,
  detail,
  onPress,
  selected,
  destructive,
}: {
  icon?: IconName;
  label: string;
  detail?: string;
  onPress: () => void;
  selected?: boolean;
  destructive?: boolean;
}) {
  const c = useColors();
  const color = destructive ? c.danger : c.text;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.surfaceAlt : 'transparent' }]}>
      {icon ? <Icon name={icon} size={20} color={destructive ? c.danger : c.textSecondary} /> : null}
      <View style={{ flex: 1 }}>
        <Text variant="headline" style={{ color }}>
          {label}
        </Text>
        {detail ? (
          <Text variant="caption" color="textSecondary">
            {detail}
          </Text>
        ) : null}
      </View>
      {selected ? <Icon name="check" size={20} color={c.accent} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: Radius.xl + 6, borderTopRightRadius: Radius.xl + 6, paddingTop: Spacing.sm },
  grabber: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: Spacing.md },
  header: { paddingHorizontal: Spacing.lg, marginBottom: Spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: 14, paddingHorizontal: Spacing.sm, borderRadius: Radius.md },
});
