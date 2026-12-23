'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import { Logo } from '@/components/brand/logo';
import { Icon, type IconName } from '@/components/icon';
import { haptic, Spinner } from '@/components/ui/button';
import { CollapsingHeader, useLargeTitleStyle, useScrollY } from '@/components/ui/collapsing-header';
import { Chip, SectionHeader } from '@/components/ui/surface';
import { Text } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Radius, Spacing } from '@/constants/theme';
import { notificationsSupported, requestPermission } from '@/services/notifications';
import { isIos, promptInstall, useInstallState } from '@/services/pwa';
import { songStorageBytes } from '@/services/song-files';
import { useSongs } from '@/store/library';
import { resetTours, settingsStore, useSettings, type EngineChoice, type NoteLabels, type PlaybackSource, type ThemeMode } from '@/store/settings';

const VERSION = 'Web 1.3.0';

function Group({ children }: { children: ReactNode }) {
  return <div style={{ borderRadius: Radius.lg, border: '1px solid var(--border)', background: 'var(--surface)', overflow: 'hidden' }}>{children}</div>;
}

function Row({
  icon,
  title,
  detail,
  right,
  onPress,
  href,
  last,
  disabled,
}: {
  icon: IconName;
  title: string;
  detail?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  /** External link (opens in a new tab). */
  href?: string;
  last?: boolean;
  disabled?: boolean;
}) {
  const interactive = !!(onPress || href) && !disabled;
  const body = (
    <div
      style={{
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
        padding: `14px ${Spacing.lg}px`,
        borderBottom: last ? undefined : '1px solid var(--border)',
        opacity: disabled ? 0.55 : 1,
        textAlign: 'left',
        width: '100%',
      }}
    >
      <span
        style={{
          width: 32,
          height: 32,
          borderRadius: 10,
          background: 'var(--accentSoft)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <Icon name={icon} size={18} color="var(--accentText)" />
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <Text variant="headline">{title}</Text>
        {detail ? (
          <Text variant="caption" color="textSecondary">
            {detail}
          </Text>
        ) : null}
      </span>
      {right ?? (interactive ? <Icon name="chevronRight" size={18} color="var(--textTertiary)" /> : null)}
    </div>
  );
  if (href && !disabled)
    return (
      <a href={href} target="_blank" rel="noreferrer" className="ew-row-press" style={{ display: 'block' }}>
        {body}
      </a>
    );
  if (!interactive) return body;
  return (
    <button type="button" onClick={onPress} className="ew-row-press" style={{ display: 'block', width: '100%' }}>
      {body}
    </button>
  );
}

function Toggle({ value, onChange, label, disabled }: { value: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        haptic('selection');
        onChange(!value);
      }}
      style={{
        width: 51,
        height: 31,
        borderRadius: 16,
        padding: 2,
        flexShrink: 0,
        background: value ? 'var(--accent)' : 'var(--border)',
        transition: 'background-color 0.2s ease',
        position: 'relative',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <span
        style={{
          display: 'block',
          width: 27,
          height: 27,
          borderRadius: '50%',
          background: '#FFFFFF',
          boxShadow: '0 2px 4px rgba(0,0,0,0.25)',
          transform: value ? 'translateX(20px)' : 'translateX(0)',
          transition: 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />
    </button>
  );
}

function Block({ children, first }: { children: ReactNode; first?: boolean }) {
  return (
    <div style={{ padding: Spacing.lg, display: 'flex', flexDirection: 'column', gap: 4, borderTop: first ? undefined : '1px solid var(--border)' }}>{children}</div>
  );
}

function Chips({ children }: { children: ReactNode }) {
  return <div style={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginTop: Spacing.sm }}>{children}</div>;
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

function useStorageUsage(ids: string[]) {
  const key = ids.join(',');
  const [state, setState] = useState<{ key: string; bytes: number } | null>(null);
  useEffect(() => {
    let alive = true;
    Promise.all(ids.map((id) => songStorageBytes(id).catch(() => 0))).then((sizes) => {
      if (alive) setState({ key, bytes: sizes.reduce((a, b) => a + b, 0) });
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state && state.key === key ? state.bytes : null;
}

function useNotificationPermission() {
  const read = () => (notificationsSupported() ? Notification.permission : 'unsupported');
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>(read);
  useEffect(() => {
    const onVis = () => setPerm(read());
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  return [perm, () => setPerm(read())] as const;
}

export default function SettingsScreen() {
  const router = useRouter();
  const { scrollY } = useScrollY();
  const largeTitle = useLargeTitleStyle(scrollY, 30);
  const s = useSettings((x) => x);
  const songs = useSongs();
  const installState = useInstallState();
  const [permission, refreshPermission] = useNotificationPermission();
  const [canVibrate] = useState(() => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function');
  const storage = useStorageUsage(songs.map((x) => x.id));

  const setTheme = (mode: ThemeMode) => {
    haptic('selection');
    settingsStore.set({ themeMode: mode });
  };

  const setNotify = async (on: boolean) => {
    if (on) {
      if (!notificationsSupported()) {
        showToast(isIos() ? 'On iPhone, add Earworm to your Home Screen to get notifications.' : 'This browser doesn’t support notifications.', {
          tone: 'error',
        });
        return;
      }
      const granted = await requestPermission();
      refreshPermission();
      if (!granted) {
        showToast('Notifications are blocked in your browser settings.', { tone: 'error' });
        return;
      }
    }
    settingsStore.set({ notifyOnComplete: on });
  };

  const tellAFriend = async () => {
    const text = 'I’m learning songs on piano with Earworm – it transcribes the keys and explains the theory 🎹';
    const url = window.location.origin;
    try {
      if (navigator.share) await navigator.share({ text, url });
      else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        showToast('Link copied to the clipboard.', { tone: 'success' });
      }
    } catch {
      // Cancelled.
    }
  };

  const ready = songs.filter((x) => x.status === 'ready').length;
  const notifyOn = s.notifyOnComplete && permission === 'granted';
  const notifyDetail =
    permission === 'unsupported'
      ? isIos()
        ? 'Add Earworm to your Home Screen to enable alerts'
        : 'Not supported in this browser'
      : permission === 'denied'
        ? 'Blocked in your browser settings'
        : 'Alert me when a song is ready, even if this tab is in the background';

  const installRow =
    installState === 'installed' ? (
      <Row icon="install" title="Install app" detail="Earworm is installed on this device" right={<Icon name="checkCircle" size={20} color="var(--success)" />} last />
    ) : installState === 'prompt' ? (
      <Row
        icon="install"
        title="Install app"
        detail="Add Earworm to your home screen – full screen, works offline"
        onPress={() => {
          void promptInstall().then((ok) => {
            if (ok) showToast('Earworm is installed.', { tone: 'success' });
          });
        }}
        last
      />
    ) : installState === 'ios' ? (
      <Row
        icon="install"
        title="Install app"
        detail={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
            Tap the Share button <Icon name="iosShare" size={14} color="var(--accentText)" style={{ display: 'inline-block' }} /> then “Add to Home Screen”
          </span>
        }
        last
      />
    ) : (
      <Row icon="install" title="Install app" detail="Use your browser’s menu to install Earworm or add it to your home screen" last />
    );

  return (
    <main
      className="ew-page"
      style={{
        paddingTop: `calc(env(safe-area-inset-top) + ${Spacing.lg}px)`,
        paddingBottom: 'calc(env(safe-area-inset-bottom) + 120px)',
        display: 'flex',
        flexDirection: 'column',
        gap: Spacing.xxl,
      }}
    >
      <style>{'.ew-row-press{transition:background-color .12s ease}.ew-row-press:active{background:var(--surfaceAlt)}@media (hover:hover){.ew-row-press:hover{background:var(--surfaceAlt)}}'}</style>
      <div style={largeTitle}>
        <Text variant="display" as="h1">
          Settings
        </Text>
      </div>

      <section>
        <SectionHeader title="Appearance" />
        <Group>
          <div role="radiogroup" aria-label="Theme" style={{ display: 'flex', flexDirection: 'row', gap: Spacing.sm, padding: Spacing.md }}>
            {(
              [
                ['system', 'Automatic', 'auto'],
                ['light', 'Light', 'sun'],
                ['dark', 'Dark', 'moon'],
              ] as const
            ).map(([mode, label, icon]) => {
              const selected = s.themeMode === mode;
              const fg = selected ? 'var(--accentText)' : 'var(--textSecondary)';
              return (
                <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setTheme(mode)}
                  className="ew-pressable"
                  style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 6,
                    padding: `${Spacing.md}px 0`,
                    borderRadius: Radius.md,
                    border: `1.5px solid ${selected ? 'var(--accent)' : 'var(--border)'}`,
                    background: selected ? 'var(--accentSoft)' : 'transparent',
                  }}
                >
                  <Icon name={icon} size={22} color={fg} />
                  <Text variant="label" style={{ color: fg }}>
                    {label}
                  </Text>
                </button>
              );
            })}
          </div>
        </Group>
      </section>

      <section>
        <SectionHeader title="Practice" />
        <Group>
          <Block first>
            <Text variant="headline">Note names</Text>
            <Text variant="caption" color="textSecondary">
              Shown on keys and falling notes
            </Text>
            <Chips>
              {(
                [
                  ['letters', 'C D E'],
                  ['solfege', 'Do Re Mi'],
                  ['none', 'Off'],
                ] as [NoteLabels, string][]
              ).map(([v, label]) => (
                <Chip key={v} label={label} small selected={s.noteLabels === v} onPress={() => settingsStore.set({ noteLabels: v })} />
              ))}
            </Chips>
          </Block>
          <Block>
            <Text variant="headline">Default speed</Text>
            <Chips>
              {[0.5, 0.75, 0.9, 1].map((v) => (
                <Chip key={v} label={`${Math.round(v * 100)}%`} small selected={s.defaultSpeed === v} onPress={() => settingsStore.set({ defaultSpeed: v })} />
              ))}
            </Chips>
          </Block>
          <Block>
            <Text variant="headline">Playback sound</Text>
            <Text variant="caption" color="textSecondary">
              What you hear when you press play
            </Text>
            <Chips>
              {(
                [
                  ['mix', 'Song + piano'],
                  ['original', 'Original song'],
                  ['piano', 'Piano only'],
                ] as [PlaybackSource, string][]
              ).map(([v, label]) => (
                <Chip key={v} label={label} small selected={s.playbackSource === v} onPress={() => settingsStore.set({ playbackSource: v })} />
              ))}
            </Chips>
          </Block>
          <div style={{ borderBottom: canVibrate ? '1px solid var(--border)' : undefined }}>
            <Block>
              <Text variant="headline">Falling-notes zoom</Text>
              <Text variant="caption" color="textSecondary">
                How far ahead you can see
              </Text>
              <Chips>
                {(
                  [
                    [2, 'Close'],
                    [3, 'Normal'],
                    [5, 'Far'],
                  ] as const
                ).map(([v, label]) => (
                  <Chip key={v} label={label} small selected={s.rollWindow === v} onPress={() => settingsStore.set({ rollWindow: v })} />
                ))}
              </Chips>
            </Block>
          </div>
          {canVibrate ? (
            <Row
              icon="tap"
              title="Haptic feedback"
              right={<Toggle label="Haptic feedback" value={s.haptics} onChange={(v) => settingsStore.set({ haptics: v })} />}
              last
            />
          ) : null}
        </Group>
      </section>

      <section>
        <SectionHeader title="Transcription" />
        <Group>
          <Block first>
            <Text variant="headline">Engine for new songs</Text>
            <Text variant="caption" color="textSecondary">
              {s.engine === 'piano'
                ? 'Piano: a model trained on concert piano recordings. Most accurate notes, timing and dynamics; takes a few minutes per song.'
                : 'Fast: Basic Pitch. Done in about a minute and copes with any instrument, but less precise on piano.'}
            </Text>
            <Chips>
              {(
                [
                  ['piano', 'Piano · accurate'],
                  ['basic', 'Fast'],
                ] as [EngineChoice, string][]
              ).map(([v, label]) => (
                <Chip key={v} label={label} small selected={s.engine === v} onPress={() => settingsStore.set({ engine: v })} />
              ))}
            </Chips>
          </Block>
        </Group>
      </section>

      <section>
        <SectionHeader title="Notifications" />
        <Group>
          <Row
            icon="bell"
            title="Transcription finished"
            detail={notifyDetail}
            right={<Toggle label="Transcription finished alerts" value={notifyOn} onChange={setNotify} disabled={permission === 'unsupported' && !isIos()} />}
          />
          <Row
            icon="clock"
            title="Daily practice reminder"
            detail="Not available on the web – browsers can’t schedule daily alerts. Use the Earworm app for reminders."
            right={<Toggle label="Daily practice reminder" value={false} onChange={() => undefined} disabled />}
            disabled
            last
          />
        </Group>
      </section>

      <section>
        <SectionHeader title="Storage" />
        <Group>
          <Row
            icon="library"
            title="Songs on this device"
            detail={
              storage === null ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Spinner size={11} /> Calculating…
                </span>
              ) : (
                `${songs.length} song${songs.length === 1 ? '' : 's'} · ${formatBytes(storage)} used by audio and transcriptions`
              )
            }
            last
          />
        </Group>
      </section>

      <section>
        <SectionHeader title="Help" />
        <Group>
          <Row
            icon="tips"
            title="Replay feature tips"
            detail="Show the guided tour on each screen again"
            onPress={() => {
              resetTours();
              showToast('Tips will appear again as you explore.', { tone: 'success' });
              router.push('/');
            }}
          />
          <Row
            icon="sparkles"
            title="Replay welcome walkthrough"
            onPress={() => {
              settingsStore.set({ onboarded: false });
              router.replace('/onboarding');
            }}
          />
          <Row icon="share" title="Tell a friend" onPress={() => void tellAFriend()} />
          {installRow}
        </Group>
      </section>

      <section>
        <SectionHeader title="About" />
        <Group>
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.lg, borderBottom: '1px solid var(--border)' }}>
            <Logo size={52} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <Text variant="headline">Earworm</Text>
              <Text variant="caption" color="textSecondary">
                {VERSION} · {ready} song{ready === 1 ? '' : 's'} transcribed
              </Text>
            </div>
          </div>
          <Row icon="info" title="Privacy" detail="Transcription runs entirely in your browser. Your audio is never uploaded." />
          <Row
            icon="waveform"
            title="Transcription models"
            detail="Piano: High-resolution Piano Transcription by ByteDance (Kong et al.), with robustness-trained weights by Edwards et al. 2024 (CC-BY-4.0). Fast: Basic Pitch by Spotify (Apache-2.0). Both run in your browser with LiteRT (TensorFlow Lite)."
            href="https://github.com/bytedance/piano_transcription"
          />
          <Row
            icon="music"
            title="Piano sound"
            detail="Salamander Grand Piano by Alexander Holm (CC BY 3.0), a sampled Yamaha C5 concert grand."
            href="https://archive.org/details/SalamanderGrandPianoV3"
            last
          />
        </Group>
      </section>

      <CollapsingHeader title="Settings" scrollY={scrollY} collapseAt={30} />
    </main>
  );
}
