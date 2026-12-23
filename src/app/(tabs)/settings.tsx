import * as Application from 'expo-application';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Linking, Pressable, Share, StyleSheet, Switch, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Logo } from '@/components/brand/logo';
import { haptic, IconButton } from '@/components/ui/button';
import { Icon, type IconName } from '@/components/ui/icon';
import { Chip, SectionHeader } from '@/components/ui/surface';
import { showToast } from '@/components/ui/toast';
import { CollapsingHeader, useLargeTitleStyle, useScrollY } from '@/components/ui/collapsing-header';
import { Text } from '@/components/ui/text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useColors } from '@/hooks/use-theme';
import { getPermissionStatus, registerForPush, requestPermission, syncPracticeReminder } from '@/services/notifications';
import { useSongs } from '@/store/library';
import { resetTours, settingsStore, useSettings, type EngineChoice, type NoteLabels, type ThemeMode } from '@/store/settings';

function Group({ children }: { children: ReactNode }) {
  const c = useColors();
  return <View style={[styles.group, { backgroundColor: c.surface, borderColor: c.border }]}>{children}</View>;
}

function Row({
  icon,
  title,
  detail,
  right,
  onPress,
  last,
}: {
  icon: IconName;
  title: string;
  detail?: string;
  right?: ReactNode;
  onPress?: () => void;
  last?: boolean;
}) {
  const c = useColors();
  const body = (
    <View
      style={[
        styles.row,
        !last && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: c.border,
        },
      ]}>
      <View style={[styles.rowIcon, { backgroundColor: c.accentSoft }]}>
        <Icon name={icon} size={18} color={c.accentText} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="headline">{title}</Text>
        {detail ? (
          <Text variant="caption" color="textSecondary">
            {detail}
          </Text>
        ) : null}
      </View>
      {right ?? (onPress ? <Icon name="chevronRight" size={18} color={c.textTertiary} /> : null)}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => pressed && { opacity: 0.6 }}>
      {body}
    </Pressable>
  );
}

function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const c = useColors();
  return (
    <Switch
      value={value}
      onValueChange={(v) => {
        haptic('selection');
        onChange(v);
      }}
      accessibilityLabel={label}
      trackColor={{ true: c.accent, false: c.border }}
      thumbColor="#FFFFFF"
    />
  );
}

function formatHour(h: number, m: number) {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export default function SettingsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { scrollY, onScroll } = useScrollY();
  const largeTitle = useLargeTitleStyle(scrollY, 30);
  const s = useSettings((x) => x);
  const songs = useSongs();
  const [pushToken, setPushToken] = useState<string | null>(null);
  const [registering, setRegistering] = useState(false);

  const setTheme = (mode: ThemeMode) => {
    haptic('selection');
    settingsStore.set({ themeMode: mode });
  };

  const setReminder = async (on: boolean) => {
    if (on) {
      const granted = await requestPermission();
      if (!granted) {
        showToast('Allow notifications in system settings to get reminders.', {
          tone: 'error',
          action: { label: 'Open', onPress: () => void Linking.openSettings() },
        });
        return;
      }
    }
    settingsStore.set({ practiceReminder: on });
    await syncPracticeReminder();
    if (on) showToast(`Daily reminder set for ${formatHour(s.reminderHour, s.reminderMinute)}`, { tone: 'success' });
  };

  const shiftReminder = async (minutes: number) => {
    const total = (s.reminderHour * 60 + s.reminderMinute + minutes + 1440) % 1440;
    settingsStore.set({
      reminderHour: Math.floor(total / 60),
      reminderMinute: total % 60,
    });
    await syncPracticeReminder();
  };

  const setNotify = async (on: boolean) => {
    if (on && (await getPermissionStatus()) !== 'granted') {
      const granted = await requestPermission();
      if (!granted) {
        showToast('Notifications are blocked in system settings.', {
          tone: 'error',
          action: { label: 'Open', onPress: () => void Linking.openSettings() },
        });
        return;
      }
    }
    settingsStore.set({ notifyOnComplete: on });
  };

  const register = async () => {
    setRegistering(true);
    const res = await registerForPush();
    setRegistering(false);
    if (res.token) {
      setPushToken(res.token);
      showToast('Push notifications are set up on this device.', {
        tone: 'success',
      });
    } else
      showToast(res.error ?? 'Couldn’t register for push notifications.', {
        tone: 'error',
      });
  };

  const version = `${Application.nativeApplicationVersion ?? '1.0.0'} (${Application.nativeBuildVersion ?? '1'})`;
  const ready = songs.filter((x) => x.status === 'ready').length;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + Spacing.lg,
            paddingBottom: insets.bottom + 120,
          },
        ]}>
        <Animated.View style={largeTitle}>
          <Text variant="display">Settings</Text>
        </Animated.View>

        <View>
          <SectionHeader title="Appearance" />
          <Group>
            <View style={styles.themeRow}>
              {(
                [
                  ['system', 'Automatic', 'auto'],
                  ['light', 'Light', 'sun'],
                  ['dark', 'Dark', 'moon'],
                ] as const
              ).map(([mode, label, icon]) => {
                const selected = s.themeMode === mode;
                return (
                  <Pressable
                    key={mode}
                    onPress={() => setTheme(mode)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    style={[
                      styles.themeOption,
                      {
                        borderColor: selected ? c.accent : c.border,
                        backgroundColor: selected ? c.accentSoft : 'transparent',
                      },
                    ]}>
                    <Icon name={icon} size={22} color={selected ? c.accentText : c.textSecondary} />
                    <Text
                      variant="label"
                      style={{
                        color: selected ? c.accentText : c.textSecondary,
                      }}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Group>
        </View>

        <View>
          <SectionHeader title="Practice" />
          <Group>
            <View style={styles.block}>
              <Text variant="headline">Note names</Text>
              <Text variant="caption" color="textSecondary">
                Shown on keys and falling notes
              </Text>
              <View style={styles.chips}>
                {(
                  [
                    ['letters', 'C D E'],
                    ['solfege', 'Do Re Mi'],
                    ['none', 'Off'],
                  ] as [NoteLabels, string][]
                ).map(([v, label]) => (
                  <Chip key={v} label={label} small selected={s.noteLabels === v} onPress={() => settingsStore.set({ noteLabels: v })} />
                ))}
              </View>
            </View>
            <View
              style={[
                styles.block,
                {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: c.border,
                },
              ]}>
              <Text variant="headline">Default speed</Text>
              <View style={styles.chips}>
                {[0.5, 0.75, 0.9, 1].map((v) => (
                  <Chip
                    key={v}
                    label={`${Math.round(v * 100)}%`}
                    small
                    selected={s.defaultSpeed === v}
                    onPress={() => settingsStore.set({ defaultSpeed: v })}
                  />
                ))}
              </View>
            </View>
            <View
              style={[
                styles.block,
                {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: c.border,
                },
              ]}>
              <Text variant="headline">Falling-notes zoom</Text>
              <Text variant="caption" color="textSecondary">
                How far ahead you can see
              </Text>
              <View style={styles.chips}>
                {(
                  [
                    [2, 'Close'],
                    [3, 'Normal'],
                    [5, 'Far'],
                  ] as const
                ).map(([v, label]) => (
                  <Chip key={v} label={label} small selected={s.rollWindow === v} onPress={() => settingsStore.set({ rollWindow: v })} />
                ))}
              </View>
            </View>
            <Row
              icon="tap"
              title="Haptic feedback"
              right={<Toggle label="Haptic feedback" value={s.haptics} onChange={(v) => settingsStore.set({ haptics: v })} />}
              last
            />
          </Group>
        </View>

        <View>
          <SectionHeader title="Transcription" />
          <Group>
            <View style={styles.block}>
              <Text variant="headline">Engine for new songs</Text>
              <Text variant="caption" color="textSecondary">
                {s.engine === 'piano'
                  ? 'Piano: a model trained on concert piano recordings. Most accurate notes, timing and dynamics; takes a few minutes per song.'
                  : 'Fast: Basic Pitch. Done in about a minute and copes with any instrument, but less precise on piano.'}
              </Text>
              <View style={styles.chips}>
                {(
                  [
                    ['piano', 'Piano · accurate'],
                    ['basic', 'Fast'],
                  ] as [EngineChoice, string][]
                ).map(([v, label]) => (
                  <Chip key={v} label={label} small selected={s.engine === v} onPress={() => settingsStore.set({ engine: v })} />
                ))}
              </View>
            </View>
          </Group>
        </View>

        <View>
          <SectionHeader title="Notifications" />
          <Group>
            <Row
              icon="bell"
              title="Transcription finished"
              detail="Alert me when a song is ready"
              right={<Toggle label="Transcription finished alerts" value={s.notifyOnComplete} onChange={setNotify} />}
            />
            <Row
              icon="clock"
              title="Daily practice reminder"
              detail={s.practiceReminder ? `Every day at ${formatHour(s.reminderHour, s.reminderMinute)}` : 'Off'}
              right={<Toggle label="Daily practice reminder" value={s.practiceReminder} onChange={setReminder} />}
            />
            {s.practiceReminder ? (
              <View style={[styles.timeRow, { borderBottomColor: c.border }]}>
                <IconButton icon="back" label="Earlier" tone="soft" size={36} onPress={() => shiftReminder(-30)} />
                <Text variant="title" style={{ minWidth: 110, textAlign: 'center' }}>
                  {formatHour(s.reminderHour, s.reminderMinute)}
                </Text>
                <IconButton icon="chevronRight" label="Later" tone="soft" size={36} onPress={() => shiftReminder(30)} />
              </View>
            ) : null}
            <Row
              icon="sparkles"
              title="Remote push notifications"
              detail={pushToken ? 'Registered – tap to share your device token' : 'Register this device with Earworm’s push service'}
              onPress={pushToken ? () => void Share.share({ message: pushToken }) : register}
              right={
                registering ? (
                  <Text variant="label" color="textSecondary">
                    …
                  </Text>
                ) : undefined
              }
              last
            />
          </Group>
        </View>

        <View>
          <SectionHeader title="Help" />
          <Group>
            <Row
              icon="tips"
              title="Replay feature tips"
              detail="Show the guided tour on each screen again"
              onPress={() => {
                resetTours();
                showToast('Tips will appear again as you explore.', {
                  tone: 'success',
                });
                router.navigate('/');
              }}
            />
            <Row icon="sparkles" title="Replay welcome walkthrough" onPress={() => (settingsStore.set({ onboarded: false }), router.replace('/onboarding'))} />
            <Row
              icon="share"
              title="Tell a friend"
              onPress={() =>
                void Share.share({
                  message: 'I’m learning songs on piano with Earworm – it transcribes the keys and explains the theory 🎹',
                })
              }
              last
            />
          </Group>
        </View>

        <View>
          <SectionHeader title="About" />
          <Group>
            <View style={styles.about}>
              <Logo size={52} />
              <View style={{ flex: 1 }}>
                <Text variant="headline">Earworm</Text>
                <Text variant="caption" color="textSecondary">
                  Version {version} · {ready} song{ready === 1 ? '' : 's'} transcribed
                </Text>
              </View>
            </View>
            <Row icon="info" title="Privacy" detail="Transcription runs entirely on your device. Your audio is never uploaded." />
            <Row
              icon="waveform"
              title="Transcription models"
              detail="Piano: High-resolution Piano Transcription by ByteDance (Kong et al.), with robustness-trained weights by Edwards et al. 2024 (CC-BY-4.0). Fast: Basic Pitch by Spotify (Apache-2.0). Both run on-device with TensorFlow Lite."
              onPress={() => void Linking.openURL('https://github.com/bytedance/piano_transcription')}
            />
            <Row
              icon="music"
              title="Piano sound"
              detail="Salamander Grand Piano by Alexander Holm (CC BY 3.0), a sampled Yamaha C5 concert grand."
              onPress={() => void Linking.openURL('https://archive.org/details/SalamanderGrandPianoV3')}
              last
            />
          </Group>
        </View>
      </Animated.ScrollView>
      <CollapsingHeader title="Settings" scrollY={scrollY} collapseAt={30} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.xxl,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  group: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
  },
  rowIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeRow: { flexDirection: 'row', gap: Spacing.sm, padding: Spacing.md },
  themeOption: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1.5,
  },
  block: { padding: Spacing.lg, gap: 4 },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  about: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
  },
});
