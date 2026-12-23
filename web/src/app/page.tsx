'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

import { LogoMark } from '@/components/brand/logo';
import { Icon } from '@/components/icon';
import { LinkImportSheet } from '@/components/library/link-import-sheet';
import { SongRow } from '@/components/library/song-row';
import { TourTarget, useTour, type TourStep } from '@/components/tour/tour';
import { BRAND_GRADIENT, Button, IconButton } from '@/components/ui/button';
import { CollapsingHeader, useLargeTitleStyle, useScrollY } from '@/components/ui/collapsing-header';
import { Sheet, SheetRow } from '@/components/ui/sheet';
import { Card, Chip, SectionHeader } from '@/components/ui/surface';
import { Text } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { importDemoSong, importFiles, LinkImportError, pickAndImportSongs } from '@/services/import';
import { enqueueTranscription, onJobComplete } from '@/services/jobs';
import { promptInstall, useInstallState } from '@/services/pwa';
import { deleteSong, exportMidi } from '@/services/song-actions';
import { getSong, libraryStore, updateSong, useSongs, type Song } from '@/store/library';
import { useSettings } from '@/store/settings';

type Sort = 'recent' | 'az' | 'favorites';

const INSTALL_DISMISSED_KEY = 'earworm.installCardDismissed';

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Late-night session?';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

const LIBRARY_TOUR: TourStep[] = [
  {
    target: 'import',
    icon: 'import',
    title: 'Add any song',
    body: 'Choose audio or video files, or paste a link. Transcription runs right here in your browser – no upload, no account.',
  },
  {
    target: 'demo',
    icon: 'sparkles',
    title: 'Try the demo first',
    body: 'The demo song is packed with ii–V–Is, tritone subs and gospel licks – the fastest way to see everything Earworm can explain.',
  },
  {
    icon: 'learn',
    title: 'The Learn tab',
    body: 'Every concept Earworm detects links to a lesson with playable examples. Concepts found in your songs are pinned at the top.',
  },
  {
    icon: 'settings',
    title: 'Make it yours',
    body: 'Switch between light and dark mode, choose note names or solfège, and pick a transcription engine in Settings. You can replay these tips there too.',
  },
];

const songHref = (id: string) => `/song?id=${encodeURIComponent(id)}`;

function hasFiles(e: DragEvent) {
  return !!e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files');
}

function readDismissed() {
  try {
    return localStorage.getItem(INSTALL_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function InstallCard({ state, onDismiss }: { state: 'prompt' | 'ios'; onDismiss: () => void }) {
  return (
    <Card style={{ display: 'flex', flexDirection: 'column', gap: Spacing.md }}>
      <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md }}>
        <span style={iconCircle('var(--accentSoft)')}>
          <Icon name="install" size={22} color="var(--accentText)" />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Text variant="headline">Install Earworm</Text>
          <Text variant="caption" color="textSecondary" style={{ marginTop: 2 }}>
            Add it to your home screen for a full-screen app that opens instantly and works offline.
          </Text>
        </div>
        <IconButton icon="close" label="Dismiss" size={32} color="var(--textTertiary)" onPress={onDismiss} style={{ margin: -4 }} />
      </div>
      {state === 'prompt' ? (
        <Button
          title="Install app"
          icon="install"
          size="sm"
          variant="secondary"
          style={{ alignSelf: 'flex-start' }}
          onPress={() => {
            void promptInstall().then((ok) => {
              if (ok) showToast('Earworm is installed.', { tone: 'success' });
            });
          }}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: Spacing.sm, padding: Spacing.md, borderRadius: Radius.md, background: 'var(--surfaceAlt)' }}>
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
            <span style={stepNumber}>1</span>
            <Text variant="callout" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              Tap the Share button <Icon name="iosShare" size={18} color="var(--accent)" />
            </Text>
          </div>
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
            <span style={stepNumber}>2</span>
            <Text variant="callout">Choose “Add to Home Screen”</Text>
          </div>
        </div>
      )}
    </Card>
  );
}

const stepNumber: CSSProperties = {
  width: 22,
  height: 22,
  borderRadius: 11,
  background: 'var(--accentSoft)',
  color: 'var(--accentText)',
  fontSize: 12,
  fontWeight: 700,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
};

function iconCircle(bg: string): CSSProperties {
  return { width: 44, height: 44, borderRadius: 22, background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 };
}

export default function LibraryScreen() {
  const router = useRouter();
  const { scrollY } = useScrollY();
  const largeTitle = useLargeTitleStyle(scrollY, 110);
  const songs = useSongs();
  const toursSeen = useSettings((s) => s.toursSeen);
  const tour = useTour();
  const installState = useInstallState();
  const [installDismissed, setInstallDismissed] = useState(readDismissed);
  const [busy, setBusy] = useState<'import' | 'demo' | null>(null);
  const [menuFor, setMenuFor] = useState<Song | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [renaming, setRenaming] = useState<Song | null>(null);
  const [renameText, setRenameText] = useState('');
  const [deleting, setDeleting] = useState<Song | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('recent');
  const [dragging, setDragging] = useState(false);
  const renameRef = useRef<HTMLInputElement>(null);
  const finePointer = useMemo(() => window.matchMedia?.('(pointer: fine)').matches ?? false, []);

  const hasDemo = songs.some((s) => s.isDemo);

  // First-run tips.
  useEffect(() => {
    if (toursSeen.includes('library') || tour.active) return;
    const t = setTimeout(() => {
      const demoPresent = libraryStore.get().songs.some((s) => s.isDemo);
      tour.start(
        'library',
        LIBRARY_TOUR.filter((s) => s.target !== 'demo' || !demoPresent),
      );
    }, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toursSeen]);

  useEffect(() => {
    const unsubscribe = onJobComplete((id, ok) => {
      const song = getSong(id);
      if (!song) return;
      if (ok)
        showToast(`“${song.title}” is ready`, {
          tone: 'success',
          icon: 'checkCircle',
          action: { label: 'Open', onPress: () => router.push(songHref(id)) },
        });
      else if (song.error !== 'Cancelled.') showToast(`Couldn’t transcribe “${song.title}”`, { tone: 'error' });
    });
    return () => {
      unsubscribe();
    };
  }, [router]);

  const queuedToast = (ids: string[]) => {
    if (ids.length === 1) showToast('Transcribing… you can keep using the app.', { icon: 'waveform' });
    else if (ids.length > 1) showToast(`${ids.length} songs queued – they’ll transcribe one after another.`, { icon: 'waveform' });
  };

  // Desktop: drop audio/video files anywhere on the page.
  useEffect(() => {
    let depth = 0;
    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth++;
      setDragging(true);
    };
    const onOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };
    const onLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      const files = Array.from(e.dataTransfer?.files ?? []).filter(
        (f) => f.type.startsWith('audio/') || f.type.startsWith('video/') || /\.(mp3|m4a|aac|wav|flac|ogg|opus|aiff?|caf|mp4|m4v|mov|webm)$/i.test(f.name),
      );
      if (!files.length) {
        showToast('Drop an audio or video file to import it.', { tone: 'error' });
        return;
      }
      importFiles(files).then(queuedToast, () => showToast('That file couldn’t be imported.', { tone: 'error' }));
    };
    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragover', onOver);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = q ? songs.filter((s) => `${s.title} ${s.artist ?? ''} ${s.keyName ?? ''}`.toLowerCase().includes(q)) : songs;
    if (sort === 'favorites') list = list.filter((s) => s.favorite);
    const sorted = [...list];
    if (sort === 'az') sorted.sort((a, b) => a.title.localeCompare(b.title));
    else sorted.sort((a, b) => (b.lastPlayedAt ?? b.createdAt) - (a.lastPlayedAt ?? a.createdAt));
    return sorted;
  }, [songs, query, sort]);

  const onImport = async () => {
    setBusy('import');
    try {
      queuedToast(await pickAndImportSongs());
    } catch (e) {
      showToast(e instanceof LinkImportError ? e.message : 'That file couldn’t be imported.', { tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const onDemo = async () => {
    setBusy('demo');
    try {
      const id = await importDemoSong();
      const s = getSong(id);
      if (s?.status === 'ready') router.push(songHref(id));
      else showToast('Transcribing the demo – about 10 seconds.', { icon: 'sparkles' });
    } catch {
      showToast('Couldn’t load the demo song.', { tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const openSong = (song: Song) => {
    if (song.status === 'ready') router.push(songHref(song.id));
    else if (song.status === 'failed') {
      enqueueTranscription(song.id);
      showToast('Retrying transcription…', { icon: 'refresh' });
    } else showToast('Still transcribing – hang tight!', { icon: 'waveform' });
  };

  const saveRename = () => {
    if (renaming && renameText.trim()) updateSong(renaming.id, { title: renameText.trim() });
    setRenaming(null);
  };

  useEffect(() => {
    if (!renaming) return;
    const t = setTimeout(() => renameRef.current?.select(), 260);
    return () => clearTimeout(t);
  }, [renaming]);

  const showInstall = (installState === 'prompt' || installState === 'ios') && !installDismissed;

  return (
    <main className="ew-page" style={{ paddingTop: `calc(env(safe-area-inset-top) + ${Spacing.md}px)`, paddingBottom: 'calc(env(safe-area-inset-bottom) + 120px)' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: Spacing.xl, marginBottom: Spacing.md }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
          <span style={{ width: 34, height: 34, borderRadius: 10, background: BRAND_GRADIENT, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <LogoMark size={22} />
          </span>
          <span style={{ fontFamily: Fonts.display, fontWeight: 700, fontSize: 20, letterSpacing: -0.4, color: 'var(--text)' }}>Earworm</span>
        </div>

        <div style={largeTitle}>
          <Text variant="callout" color="textSecondary">
            {greeting()}
          </Text>
          <Text variant="display" as="h1">
            What are we learning today?
          </Text>
        </div>

        <TourTarget id="import">
          <div
            style={{
              borderRadius: Radius.xl,
              padding: Spacing.xl,
              display: 'flex',
              flexDirection: 'column',
              gap: Spacing.sm,
              overflow: 'hidden',
              background: `linear-gradient(135deg, ${'#0E7490'}, ${'#0D9488'} 55%, ${'#0F9F8F'})`,
            }}
          >
            <span style={{ ...iconCircle('rgba(255,255,255,0.2)'), marginBottom: 4 }}>
              <Icon name="waveform" color="#FFFFFF" size={24} />
            </span>
            <Text variant="title" as="h2" style={{ color: '#FFFFFF' }}>
              Transcribe a song
            </Text>
            <Text variant="callout" style={{ color: 'rgba(255,255,255,0.88)' }}>
              Earworm listens right in your browser and writes out every piano note – then explains the theory behind it.
            </Text>
            <div style={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginTop: Spacing.sm }}>
              <Button
                title={busy === 'import' ? 'Importing…' : 'Choose files'}
                icon="import"
                variant="secondary"
                loading={busy === 'import'}
                onPress={onImport}
                accessibilityLabel="Choose audio or video files"
              />
              <Button title="Paste a link" icon="link" variant="glass" onPress={() => setLinkOpen(true)} />
            </div>
            <Text variant="caption" style={{ color: 'rgba(255,255,255,0.78)' }}>
              MP3, M4A, WAV, FLAC or a video · {finePointer ? 'or drop files anywhere on this page' : 'pick several at once'}
            </Text>
          </div>
        </TourTarget>

        {!hasDemo ? (
          <TourTarget id="demo">
            <Card onPress={onDemo} accessibilityLabel="Try the demo song" style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
              <span style={iconCircle('var(--coralSoft)')}>
                <Icon name="sparkles" color="var(--coral)" size={22} />
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <Text variant="headline">Try the demo song</Text>
                <Text variant="caption" color="textSecondary">
                  “Sunday Glow” – 50 seconds of neo-soul piano, full of moves to learn.
                </Text>
              </span>
              {busy === 'demo' ? (
                <Text variant="label" color="accentText">
                  Loading…
                </Text>
              ) : (
                <Icon name="chevronRight" color="var(--textTertiary)" size={20} />
              )}
            </Card>
          </TourTarget>
        ) : null}

        {showInstall ? (
          <InstallCard
            state={installState as 'prompt' | 'ios'}
            onDismiss={() => {
              try {
                localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
              } catch {
                // ignore
              }
              setInstallDismissed(true);
            }}
          />
        ) : null}

        {songs.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: Spacing.md }}>
            <SectionHeader title={`Your songs · ${songs.length}`} style={{ marginBottom: 0 }} />
            {songs.length >= 5 ? (
              <label
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: Spacing.sm,
                  borderRadius: Radius.md,
                  border: '1px solid var(--border)',
                  background: 'var(--surface)',
                  padding: `0 ${Spacing.md}px`,
                  height: 44,
                }}
              >
                <Icon name="search" size={18} color="var(--textTertiary)" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search songs, artists or keys"
                  aria-label="Search your library"
                  enterKeyHint="search"
                  style={{ flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent', fontSize: 16, color: 'var(--text)', padding: 0 }}
                />
                {query ? <IconButton icon="close" label="Clear search" size={28} color="var(--textTertiary)" onPress={() => setQuery('')} /> : null}
              </label>
            ) : null}
            <div className="ew-scroll-x" style={{ display: 'flex', flexDirection: 'row', gap: Spacing.sm }}>
              <Chip label="Recent" selected={sort === 'recent'} onPress={() => setSort('recent')} small />
              <Chip label="A–Z" selected={sort === 'az'} onPress={() => setSort('az')} small />
              <Chip label="Favourites" icon="heart" selected={sort === 'favorites'} onPress={() => setSort('favorites')} small tone="coral" />
            </div>
          </div>
        ) : null}
      </div>

      {visible.length > 0 ? (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: Spacing.sm }}>
          {visible.map((s) => (
            <li key={s.id} className="ew-fade-in">
              <SongRow song={s} onPress={() => openSong(s)} onMore={() => setMenuFor(s)} />
            </li>
          ))}
        </ul>
      ) : songs.length === 0 ? (
        <div
          className="ew-fade-in"
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: Spacing.sm, padding: `${Spacing.xxxl}px ${Spacing.xl}px` }}
        >
          <Icon name="piano" size={40} color="var(--textTertiary)" />
          <Text variant="headline" align="center">
            Your library is empty
          </Text>
          <Text variant="callout" color="textSecondary" align="center">
            Upload a song you love, or start with the demo to see how Earworm breaks down a performance.
          </Text>
        </div>
      ) : (
        <div style={{ padding: `${Spacing.xxxl}px ${Spacing.xl}px` }}>
          <Text variant="callout" color="textSecondary" align="center">
            {sort === 'favorites' ? 'No favourites yet – long-press a song to add one.' : 'No songs match your search.'}
          </Text>
        </div>
      )}

      <CollapsingHeader title="Library" scrollY={scrollY} collapseAt={110} />

      {dragging ? (
        <div
          style={{
            position: 'fixed',
            inset: 12,
            zIndex: 900,
            borderRadius: Radius.xl,
            border: '2px dashed var(--accent)',
            background: 'color-mix(in srgb, var(--background) 85%, transparent)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: Spacing.md,
            pointerEvents: 'none',
          }}
        >
          <span style={{ ...iconCircle('var(--accentSoft)'), width: 64, height: 64, borderRadius: 32 }}>
            <Icon name="import" size={32} color="var(--accentText)" />
          </span>
          <Text variant="title">Drop to transcribe</Text>
          <Text variant="callout" color="textSecondary">
            Audio or video files · several at once is fine
          </Text>
        </div>
      ) : null}

      <Sheet visible={!!menuFor} onClose={() => setMenuFor(null)} title={menuFor?.title} subtitle={menuFor?.artist}>
        {menuFor ? (
          <>
            {menuFor.status === 'ready' ? (
              <SheetRow
                icon="play"
                label="Open"
                onPress={() => {
                  setMenuFor(null);
                  router.push(songHref(menuFor.id));
                }}
              />
            ) : null}
            <SheetRow
              icon="heart"
              label={menuFor.favorite ? 'Remove from favourites' : 'Add to favourites'}
              onPress={() => {
                updateSong(menuFor.id, { favorite: !menuFor.favorite });
                setMenuFor(null);
              }}
            />
            <SheetRow
              icon="edit"
              label="Rename"
              onPress={() => {
                setRenameText(menuFor.title);
                setRenaming(menuFor);
                setMenuFor(null);
              }}
            />
            {menuFor.status === 'ready' ? (
              <SheetRow
                icon="share"
                label="Export MIDI"
                detail="Open the transcription in a DAW, MuseScore or Synthesia"
                onPress={async () => {
                  const s = menuFor;
                  setMenuFor(null);
                  try {
                    const result = await exportMidi(s);
                    if (result === 'downloaded') showToast('MIDI file downloaded.', { tone: 'success', icon: 'download' });
                  } catch {
                    showToast('Couldn’t export the MIDI file.', { tone: 'error' });
                  }
                }}
              />
            ) : null}
            {menuFor.status === 'failed' ? (
              <SheetRow
                icon="refresh"
                label="Retry transcription"
                onPress={() => {
                  enqueueTranscription(menuFor.id);
                  setMenuFor(null);
                }}
              />
            ) : null}
            {menuFor.status === 'failed' && menuFor.errorDetail ? (
              <SheetRow
                icon="info"
                label="Error details"
                detail={menuFor.errorDetail}
                onPress={() => {
                  setErrorDetail(menuFor.errorDetail ?? '');
                  setMenuFor(null);
                }}
              />
            ) : null}
            <SheetRow
              icon="trash"
              label="Delete"
              destructive
              onPress={() => {
                setDeleting(menuFor);
                setMenuFor(null);
              }}
            />
          </>
        ) : null}
      </Sheet>

      <Sheet
        visible={!!deleting}
        onClose={() => setDeleting(null)}
        title={deleting ? `Delete “${deleting.title}”?` : undefined}
        subtitle="The transcription and the copy of the audio stored in Earworm will be removed. The original file on your device is not affected."
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: Spacing.sm, paddingBottom: Spacing.md }}>
          <Button
            title="Delete"
            icon="trash"
            variant="danger"
            fullWidth
            onPress={() => {
              const s = deleting;
              setDeleting(null);
              if (!s) return;
              void deleteSong(s).then(() => showToast(`Deleted “${s.title}”`));
            }}
          />
          <Button title="Cancel" variant="ghost" fullWidth onPress={() => setDeleting(null)} />
        </div>
      </Sheet>

      <Sheet visible={errorDetail !== null} onClose={() => setErrorDetail(null)} title="Error details">
        <div style={{ display: 'flex', flexDirection: 'column', gap: Spacing.md, paddingBottom: Spacing.md }}>
          <Text
            variant="mono"
            color="textSecondary"
            style={{ padding: Spacing.md, borderRadius: Radius.md, background: 'var(--surfaceAlt)', wordBreak: 'break-word', whiteSpace: 'pre-wrap' }}
          >
            {errorDetail}
          </Text>
          <div style={{ display: 'flex', flexDirection: 'row', gap: Spacing.sm }}>
            <Button
              title="Share"
              icon="share"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={async () => {
                const message = `Earworm error: ${errorDetail ?? ''}`;
                try {
                  if (navigator.share) await navigator.share({ text: message });
                  else {
                    await navigator.clipboard.writeText(message);
                    showToast('Copied to the clipboard.', { tone: 'success' });
                  }
                } catch {
                  // Cancelled.
                }
              }}
            />
            <Button title="OK" variant="ghost" style={{ flex: 1 }} onPress={() => setErrorDetail(null)} />
          </div>
        </div>
      </Sheet>

      <LinkImportSheet
        visible={linkOpen}
        onClose={() => setLinkOpen(false)}
        onImported={() => {
          setLinkOpen(false);
          showToast('Downloaded – transcribing now', { icon: 'waveform', tone: 'success' });
        }}
      />

      <Sheet visible={!!renaming} onClose={() => setRenaming(null)} title="Rename song">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveRename();
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: Spacing.lg, paddingBottom: Spacing.md }}
        >
          <input
            ref={renameRef}
            value={renameText}
            onChange={(e) => setRenameText(e.target.value)}
            maxLength={80}
            placeholder="Song title"
            aria-label="Song title"
            enterKeyHint="done"
            style={{
              height: 50,
              border: '1px solid var(--border)',
              borderRadius: Radius.md,
              padding: `0 ${Spacing.lg}px`,
              fontSize: 16,
              fontFamily: Fonts.medium,
              fontWeight: 500,
              color: 'var(--text)',
              background: 'var(--surfaceAlt)',
              outline: 'none',
              width: '100%',
            }}
          />
          <Button type="submit" title="Save" disabled={!renameText.trim()} fullWidth />
        </form>
      </Sheet>
    </main>
  );
}
