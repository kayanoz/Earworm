import { useEffect, useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';
import { useColors } from '@/hooks/use-theme';

interface ToastData {
  id: number;
  message: string;
  icon?: IconName;
  tone?: 'default' | 'success' | 'error';
  action?: { label: string; onPress: () => void };
}

let current: ToastData | null = null;
let counter = 0;
const listeners = new Set<() => void>();

export function showToast(message: string, opts: Omit<ToastData, 'id' | 'message'> = {}) {
  current = { id: ++counter, message, ...opts };
  listeners.forEach((l) => l());
}

function dismiss(id: number) {
  if (current?.id === id) {
    current = null;
    listeners.forEach((l) => l());
  }
}

export function ToastHost() {
  const toast = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
  const insets = useSafeAreaInsets();
  const c = useColors();
  const [, force] = useState(0);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => dismiss(toast.id), toast.action ? 5000 : 3000);
    return () => clearTimeout(t);
  }, [toast]);

  if (!toast) return null;
  const color = toast.tone === 'success' ? c.success : toast.tone === 'error' ? c.danger : c.accentText;
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', paddingBottom: insets.bottom + 92 }]}>
      <Animated.View
        key={toast.id}
        entering={FadeInUp.duration(200)}
        exiting={FadeOutDown.duration(160)}
        accessibilityLiveRegion="polite"
        style={[styles.toast, { backgroundColor: c.elevated, borderColor: c.border }]}>
        <Icon name={toast.icon ?? (toast.tone === 'error' ? 'error' : toast.tone === 'success' ? 'checkCircle' : 'info')} size={20} color={color} />
        <Text variant="callout" style={{ flex: 1 }}>
          {toast.message}
        </Text>
        {toast.action ? (
          <Pressable
            hitSlop={8}
            onPress={() => {
              toast.action?.onPress();
              dismiss(toast.id);
              force((x) => x + 1);
            }}>
            <Text variant="label" color="accentText">
              {toast.action.label}
            </Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  toast: {
    marginHorizontal: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
});
