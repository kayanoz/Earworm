'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from 'react';

import { Logo } from '@/components/brand/logo';
import { Icon, type IconName } from '@/components/icon';
import { MiniKeyboard } from '@/components/piano/mini-keyboard';
import { Button, haptic } from '@/components/ui/button';
import { Badge, Card, Chip } from '@/components/ui/surface';
import { Text } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useIsDark } from '@/hooks/use-theme';
import { importDemoSong, pickAndImportSongs } from '@/services/import';
import { notificationsSupported, requestPermission } from '@/services/notifications';
import { isIos, promptInstall, useInstallState } from '@/services/pwa';
import { settingsStore, useSettings } from '@/store/settings';

import styles from './onboarding.module.css';

const PROGRESSION = [
  { name: 'Dm9', numeral: 'ii9', notes: [38, 53, 57, 60, 64] },
  { name: 'G13', numeral: 'V13', notes: [43, 53, 57, 59, 64] },
  { name: 'Cmaj9', numeral: 'Imaj9', notes: [36, 52, 55, 59, 62] },
];

const column: CSSProperties = { display: 'flex', flexDirection: 'column' };
const rowBetween: CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm };
const rowCenter: CSSProperties = { display: 'flex', alignItems: 'center', gap: Spacing.sm };

function KeysIllustration() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % PROGRESSION.length), 1300);
    return () => clearInterval(t);
  }, []);
  return (
    <div style={{ ...column, width: '100%', gap: Spacing.lg, alignItems: 'center' }}>
      <Logo size={92} />
      <Card style={{ ...column, width: '100%', gap: Spacing.md }}>
        <div style={rowBetween}>
          <Text variant="display" color="accentText">
            {PROGRESSION[i].name}
          </Text>
          <Badge label={PROGRESSION[i].numeral} preserveCase />
        </div>
        <MiniKeyboard notes={PROGRESSION[i].notes} height={70} playable={false} minSpan={30} />
      </Card>
    </div>
  );
}

const BARS = [0.3, 0.6, 0.9, 0.5, 0.75, 1, 0.45, 0.8, 0.35, 0.65, 0.95, 0.5, 0.7, 0.4];
const ROLL: [number, number, number, string][] = [
  [0.1, 0.55, 0.35, 'var(--leftHand)'],
  [0.25, 0.2, 0.5, 'var(--rightHand)'],
  [0.42, 0.4, 0.3, 'var(--rightHand)'],
  [0.6, 0.1, 0.45, 'var(--leftHand)'],
  [0.75, 0.3, 0.6, 'var(--rightHand)'],
];

function UploadIllustration() {
  return (
    <Card style={{ ...column, width: '100%', gap: Spacing.lg }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, height: 70 }}>
        {BARS.map((b, k) => (
          <div key={k} style={{ flex: 1, height: 70 * b, borderRadius: 3, background: 'var(--accentSoft)' }} />
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <Icon name="chevronDown" color="var(--accent)" size={26} />
      </div>
      <div style={{ position: 'relative', height: 110, borderRadius: Radius.md, overflow: 'hidden' }}>
        {ROLL.map(([x, top, h, color], k) => (
          <div
            key={k}
            style={{
              position: 'absolute',
              left: `${x * 100}%`,
              top: `${top * 100}%`,
              height: `${h * 100}%`,
              width: 18,
              borderRadius: 6,
              background: color,
            }}
          />
        ))}
      </div>
      <div style={rowCenter}>
        <Icon name="checkCircle" color="var(--success)" size={18} />
        <Text variant="callout" color="textSecondary">
          Runs in your browser – your music never leaves your device
        </Text>
      </div>
    </Card>
  );
}

function PracticeIllustration() {
  return (
    <Card style={{ ...column, width: '100%', gap: Spacing.lg }}>
      <div style={rowBetween}>
        <Text variant="headline">Speed</Text>
        <Text variant="label" color="accentText">
          Pitch stays the same
        </Text>
      </div>
      <div style={{ display: 'flex', gap: Spacing.sm, flexWrap: 'wrap' }}>
        {['50%', '70%', '85%', '100%'].map((s, k) => (
          <Chip key={s} label={s} selected={k === 1} />
        ))}
      </div>
      <div style={{ ...rowBetween, marginTop: Spacing.sm }}>
        <div style={rowCenter}>
          <Icon name="loop" color="var(--accent)" size={20} />
          <Text variant="headline">Loop bars 9–10</Text>
        </div>
        <Badge label="On" tone="success" />
      </div>
      <div style={rowBetween}>
        <div style={rowCenter}>
          <Icon name="hand" color="var(--coral)" size={20} />
          <Text variant="headline">Mute right hand</Text>
        </div>
        <Badge label="Play along" tone="coral" />
      </div>
    </Card>
  );
}

function TheoryIllustration() {
  return (
    <Card style={{ ...column, width: '100%', gap: Spacing.md, alignItems: 'flex-start' }}>
      <Badge label="ii–V–I in C major" preserveCase />
      <Text variant="title">Dm9 → G13 → Cmaj9</Text>
      <Text variant="callout" color="textSecondary">
        The 7th of each chord falls a half step to become the 3rd of the next (C → B, F → E). That’s why this progression sounds so inevitable.
      </Text>
      <div style={{ ...rowCenter, marginTop: 4 }}>
        <Icon name="bulb" color="var(--warning)" size={18} />
        <Text variant="label" color="textSecondary">
          Loop it at 50% and play only the 3rds and 7ths.
        </Text>
      </div>
    </Card>
  );
}

function Switch({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      aria-label={label}
      className={styles.switch}
      onClick={() => {
        haptic('selection');
        onChange(!value);
      }}
    />
  );
}

function NotificationsPage() {
  const notify = useSettings((s) => s.notifyOnComplete);
  const supported = notificationsSupported();
  const row = (icon: IconName, title: string, body: string, value: boolean, onChange: (v: boolean) => void) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: Spacing.md }}>
      <div
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--accentSoft)',
        }}>
        <Icon name={icon} color="var(--accentText)" size={20} />
      </div>
      <div style={{ ...column, flex: 1, minWidth: 0 }}>
        <Text variant="headline">{title}</Text>
        <Text variant="caption" color="textSecondary">
          {body}
        </Text>
      </div>
      <Switch value={value} onChange={onChange} label={title} />
    </div>
  );
  return (
    <Card style={{ ...column, width: '100%', gap: Spacing.lg }}>
      {row('bell', 'Transcription finished', 'Long songs take a minute – we’ll ping you.', notify, (v) => settingsStore.set({ notifyOnComplete: v }))}
      {/* Daily reminders need scheduled notifications, which browsers don't offer; mobile-only. */}
      {!supported && isIos() ? (
        <div style={{ ...rowCenter, alignItems: 'flex-start' }}>
          <Icon name="info" color="var(--textTertiary)" size={16} style={{ marginTop: 1 }} />
          <Text variant="caption" color="textTertiary">
            On iPhone, notifications work once Earworm is on your Home Screen.
          </Text>
        </div>
      ) : null}
    </Card>
  );
}

/** Last page: install instructions (only when relevant) and a first song to start with. */
function StartPage({ onDemo, onImport, busy }: { onDemo: () => void; onImport: () => void; busy: 'demo' | 'import' | null }) {
  const install = useInstallState();
  return (
    <div style={{ ...column, width: '100%', gap: Spacing.lg }}>
      {install === 'ios' ? (
        <Card style={{ ...column, width: '100%', gap: Spacing.md }}>
          <div style={rowCenter}>
            <Icon name="install" color="var(--accentText)" size={20} />
            <Text variant="headline">Add Earworm to your Home Screen</Text>
          </div>
          <div style={{ ...rowCenter, flexWrap: 'wrap', rowGap: 4 }}>
            <Text variant="callout" color="textSecondary">
              In Safari, tap
            </Text>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '3px 8px',
                borderRadius: Radius.sm,
                background: 'var(--surfaceAlt)',
              }}>
              <Icon name="iosShare" size={16} color="var(--accentText)" />
              <Text variant="label">Share</Text>
            </span>
            <Text variant="callout" color="textSecondary">
              then
            </Text>
            <span style={{ padding: '3px 8px', borderRadius: Radius.sm, background: 'var(--surfaceAlt)' }}>
              <Text variant="label">Add to Home Screen</Text>
            </span>
          </div>
          <Text variant="caption" color="textTertiary">
            It opens full screen like an app, works offline and can notify you when a song is ready.
          </Text>
        </Card>
      ) : install === 'prompt' ? (
        <Card style={{ ...column, width: '100%', gap: Spacing.md }}>
          <div style={rowCenter}>
            <Icon name="install" color="var(--accentText)" size={20} />
            <Text variant="headline">Install Earworm</Text>
          </div>
          <Text variant="callout" color="textSecondary">
            Open it like an app, offline, with notifications when a song is ready.
          </Text>
          <Button title="Install" icon="install" variant="secondary" size="sm" onPress={() => void promptInstall()} style={{ alignSelf: 'flex-start' }} />
        </Card>
      ) : null}
      <Card style={{ ...column, width: '100%', gap: Spacing.md }}>
        <Button title="Try the demo song" icon="sparkles" variant="secondary" loading={busy === 'demo'} disabled={busy !== null} onPress={onDemo} fullWidth />
        <Button title="Import my own songs" icon="import" variant="ghost" loading={busy === 'import'} disabled={busy !== null} onPress={onImport} fullWidth />
        <Text variant="caption" color="textTertiary" align="center">
          Audio or video files – piano-forward recordings work best.
        </Text>
      </Card>
    </div>
  );
}

interface PageDef {
  overline: string;
  title: string;
  body: string;
  Illustration: ComponentType;
}

const PAGES: PageDef[] = [
  {
    overline: 'Welcome to Earworm',
    title: 'Hear it. See it.\nUnderstand it.',
    body: 'Earworm transcribes the piano in your favourite songs and explains the music theory behind every chord, lick and run.',
    Illustration: KeysIllustration,
  },
  {
    overline: 'Step 1 · Upload',
    title: 'Any song,\nturned into notes',
    body: 'Pick an audio or video file, paste a link, or share one from any app. An on-device neural network listens and writes out the keys – piano-forward recordings give the cleanest results.',
    Illustration: UploadIllustration,
  },
  {
    overline: 'Step 2 · Practice',
    title: 'Slow it down.\nLoop it. Nail it.',
    body: 'Falling notes and a lit-up keyboard show exactly what to play. Slow down without changing pitch, loop tricky bars and mute a hand to play along.',
    Illustration: PracticeIllustration,
  },
  {
    overline: 'Step 3 · Learn',
    title: 'Your personal\ntheory teacher',
    body: 'Every song gets a breakdown: key, chords, Roman numerals, voicings and the licks pros use – with the “why” in plain language.',
    Illustration: TheoryIllustration,
  },
  {
    overline: 'Stay in the groove',
    title: 'Let Earworm\nkeep you posted',
    body: 'Get notified when a transcription is ready and keep a daily practice streak going.',
    Illustration: NotificationsPage,
  },
];

const NOTIFY_PAGE = 4;
const START_PAGE = PAGES.length; // the extra "start" page that follows the walkthrough
const PAGE_COUNT = PAGES.length + 1;

export default function Onboarding() {
  const router = useRouter();
  const dark = useIsDark();
  const install = useInstallState();
  const scroller = useRef<HTMLDivElement>(null);
  const asked = useRef(false);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState<'demo' | 'import' | null>(null);
  const last = page === PAGE_COUNT - 1;

  /** Ask for notification permission once, from a tap (browsers require a user gesture). */
  const askNotifications = async () => {
    if (asked.current) return;
    const s = settingsStore.get();
    if (!s.notifyOnComplete) return;
    asked.current = true;
    const granted = await requestPermission().catch(() => false);
    if (!granted) settingsStore.set({ practiceReminder: false });
  };

  const complete = () => {
    haptic('success');
    settingsStore.set({ onboarded: true });
    router.replace('/');
  };

  const finish = async () => {
    await askNotifications();
    complete();
  };

  const startDemo = async () => {
    setBusy('demo');
    try {
      await importDemoSong();
      complete();
    } catch {
      setBusy(null);
      showToast('Couldn’t load the demo song. Check your connection and try again.', { tone: 'error' });
    }
  };

  const startImport = async () => {
    setBusy('import');
    try {
      // Opens the file picker straight from the tap (iOS requires it).
      const ids = await pickAndImportSongs();
      if (ids.length) complete();
      else setBusy(null);
    } catch {
      setBusy(null);
      showToast('That file couldn’t be imported. Try a different audio or video file.', { tone: 'error' });
    }
  };

  const go = (p: number) => {
    const el = scroller.current;
    el?.scrollTo({ left: p * el.clientWidth, behavior: 'smooth' });
    setPage(p);
  };

  const onScroll = () => {
    const el = scroller.current;
    if (!el || !el.clientWidth) return;
    const p = Math.round(el.scrollLeft / el.clientWidth);
    if (p !== page) setPage(p);
  };

  // Keep the current page aligned when the window is resized (desktop / rotation).
  useEffect(() => {
    const onResize = () => {
      const el = scroller.current;
      if (el) el.scrollLeft = page * el.clientWidth;
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [page]);

  const pages: { key: string; overline: string; title: string; body: string; illustration: ReactNode }[] = [
    ...PAGES.map(({ overline, title, body, Illustration }) => ({ key: overline, overline, title, body, illustration: <Illustration /> })),
    {
      key: 'start',
      overline: 'Ready when you are',
      title: 'Start with\na song you love',
      body:
        install === 'ios'
          ? 'Add Earworm to your Home Screen for the full app experience, then try the demo piece or import your own music.'
          : 'Try the demo piece to see Earworm in action, or import your own music. You can add more songs anytime from your library.',
      illustration: <StartPage onDemo={() => void startDemo()} onImport={() => void startImport()} busy={busy} />,
    },
  ];

  return (
    <div className={styles.root}>
      <div
        className={styles.gradient}
        style={{ background: `linear-gradient(180deg, ${dark ? '#0B2A2A' : '#D5F2EE'} 0%, ${dark ? '#0A0D0F' : '#F5F7F8'} 100%)` }}
      />
      <div className={styles.top}>
        <Text variant="overline" style={{ color: Brand.tealBright }}>
          Earworm
        </Text>
        {!last ? (
          <button type="button" className={styles.skip} onClick={() => go(PAGE_COUNT - 1)} aria-label="Skip walkthrough">
            <Text variant="label" color="textSecondary">
              Skip
            </Text>
          </button>
        ) : null}
      </div>
      <div ref={scroller} className={styles.pager} onScroll={onScroll}>
        {pages.map(({ key, overline, title, body, illustration }, i) => (
          <section key={key} className={styles.page} aria-label={`Page ${i + 1} of ${PAGE_COUNT}`}>
            <div className={styles.pageInner}>
              <div className={styles.illustration}>{illustration}</div>
              <div className={styles.copy}>
                <Text variant="overline" color="accentText">
                  {overline}
                </Text>
                <Text variant="hero" as="h1" style={{ marginTop: Spacing.sm, whiteSpace: 'pre-line' }}>
                  {title}
                </Text>
                <Text variant="body" color="textSecondary" style={{ marginTop: Spacing.md }}>
                  {body}
                </Text>
              </div>
            </div>
          </section>
        ))}
      </div>
      <div className={styles.footer}>
        <div className={styles.dots} role="img" aria-label={`Page ${page + 1} of ${PAGE_COUNT}`}>
          {pages.map((p, i) => (
            <div key={p.key} className={styles.dot} style={{ width: i === page ? 22 : 7, background: i === page ? 'var(--accent)' : 'var(--border)' }} />
          ))}
        </div>
        <Button
          title={last ? 'Get started' : 'Continue'}
          iconRight={last ? 'sparkles' : 'chevronRight'}
          size="lg"
          disabled={busy !== null}
          onPress={() => {
            if (last) void finish();
            else {
              if (page === NOTIFY_PAGE) void askNotifications();
              go(page + 1);
            }
          }}
          style={{ minWidth: 170 }}
        />
      </div>
    </div>
  );
}
