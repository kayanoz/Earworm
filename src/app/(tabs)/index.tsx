import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Share, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LogoMark } from '@/components/brand/logo';
import { LinkImportSheet } from '@/components/library/link-import-sheet';
import { SongRow } from '@/components/library/song-row';
import { TourTarget, useTour, type TourStep } from '@/components/tour/tour';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Sheet, SheetRow } from '@/components/ui/sheet';
import { Card, Chip, SectionHeader } from '@/components/ui/surface';
import { showToast } from '@/components/ui/toast';
import { CollapsingHeader, useLargeTitleStyle, useScrollY } from '@/components/ui/collapsing-header';
import { Text } from '@/components/ui/text';
import { Brand, Fonts, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useColors } from '@/hooks/use-theme';
import { enqueueTranscription, onJobComplete } from '@/services/jobs';
import { importDemoSong, LinkImportError, pickAndImportSongs } from '@/services/import';
import { confirmDelete, exportMidi } from '@/services/song-actions';
import { getSong, libraryStore, updateSong, useSongs, type Song } from '@/store/library';
import { useSettings } from '@/store/settings';

type Sort = 'recent' | 'az' | 'favorites';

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
    body: 'Choose an audio or video file, paste a link, or tap Share → Earworm in any app. Transcription runs on your phone – no upload, no account.',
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
    body: 'Switch between light and dark mode, choose note names or solfège, and set a daily practice reminder in Settings. You can replay these tips there too.',
  },
];

export default function LibraryScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { scrollY, onScroll } = useScrollY();
  const largeTitle = useLargeTitleStyle(scrollY, 110);
  const songs = useSongs();
  const toursSeen = useSettings((s) => s.toursSeen);
  const tour = useTour();
  const [busy, setBusy] = useState<'import' | 'demo' | null>(null);
  const [menuFor, setMenuFor] = useState<Song | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [renaming, setRenaming] = useState<Song | null>(null);
  const [renameText, setRenameText] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('recent');

  const hasDemo = songs.some((s) => s.isDemo);

  useFocusEffect(
    useCallback(() => {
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
    }, [toursSeen]),
  );

  useEffect(() => {
    const unsubscribe = onJobComplete((id, ok) => {
      const song = getSong(id);
      if (!song) return;
      if (ok)
        showToast(`“${song.title}” is ready`, {
          tone: 'success',
          icon: 'checkCircle',
          action: { label: 'Open', onPress: () => router.push(`/song/${id}`) },
        });
      else if (song.error !== 'Cancelled.') showToast(`Couldn’t transcribe “${song.title}”`, { tone: 'error' });
    });
    return () => {
      unsubscribe();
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
      const ids = await pickAndImportSongs();
      if (ids.length === 1) showToast('Transcribing… you can keep using the app.', { icon: 'waveform' });
      else if (ids.length > 1)
        showToast(`${ids.length} songs queued – they’ll transcribe one after another.`, { icon: 'waveform' });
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
      if (s?.status === 'ready') router.push(`/song/${id}`);
      else
        showToast('Transcribing the demo – about 10 seconds.', {
          icon: 'sparkles',
        });
    } catch {
      showToast('Couldn’t load the demo song.', { tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const openSong = (song: Song) => {
    if (song.status === 'ready') router.push(`/song/${song.id}`);
    else if (song.status === 'failed') {
      enqueueTranscription(song.id);
      showToast('Retrying transcription…', { icon: 'refresh' });
    } else showToast('Still transcribing – hang tight!', { icon: 'waveform' });
  };

  const header = (
    <View style={{ gap: Spacing.xl }}>
      <View style={styles.brandRow}>
        <View style={styles.brand}>
          <LinearGradient colors={Brand.gradient} style={styles.brandBadge} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
            <LogoMark size={22} />
          </LinearGradient>
          <Text
            style={{
              fontFamily: Fonts.display,
              fontSize: 20,
              color: c.text,
              letterSpacing: -0.4,
            }}>
            Earworm
          </Text>
        </View>
      </View>
      <Animated.View style={largeTitle}>
        <Text variant="callout" color="textSecondary">
          {greeting()}
        </Text>
        <Text variant="display">What are we learning today?</Text>
      </Animated.View>

      <TourTarget id="import">
        <LinearGradient colors={Brand.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <View style={styles.heroIcon}>
            <Icon name="waveform" color="#FFFFFF" size={24} />
          </View>
          <Text variant="title" style={{ color: '#FFFFFF' }}>
            Transcribe a song
          </Text>
          <Text variant="callout" style={{ color: 'rgba(255,255,255,0.88)' }}>
            Earworm listens on-device and writes out every piano note – then explains the theory behind it.
          </Text>
          <View style={styles.heroActions}>
            <Button
              title={busy === 'import' ? 'Importing…' : 'Choose a file'}
              icon="import"
              variant="secondary"
              loading={busy === 'import'}
              onPress={onImport}
              accessibilityLabel="Choose an audio or video file"
            />
            <Button title="Paste a link" icon="link" variant="glass" onPress={() => setLinkOpen(true)} />
          </View>
          <Text variant="caption" style={{ color: 'rgba(255,255,255,0.78)' }}>
            MP3, M4A, WAV, FLAC or a video · or Share → Earworm from any app
          </Text>
        </LinearGradient>
      </TourTarget>

      {!hasDemo ? (
        <TourTarget id="demo">
          <Card onPress={onDemo} style={styles.demoCard} accessibilityLabel="Try the demo song">
            <View style={[styles.demoIcon, { backgroundColor: c.coralSoft }]}>
              <Icon name="sparkles" color={c.coral} size={22} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="headline">Try the demo song</Text>
              <Text variant="caption" color="textSecondary">
                “Sunday Glow” – 50 seconds of neo-soul piano, full of moves to learn.
              </Text>
            </View>
            {busy === 'demo' ? (
              <Text variant="label" color="accentText">
                Loading…
              </Text>
            ) : (
              <Icon name="chevronRight" color={c.textTertiary} size={20} />
            )}
          </Card>
        </TourTarget>
      ) : null}

      {songs.length > 0 ? (
        <View style={{ gap: Spacing.md }}>
          <SectionHeader title={`Your songs · ${songs.length}`} />
          {songs.length >= 5 ? (
            <View style={[styles.search, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Icon name="search" size={18} color={c.textTertiary} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search songs, artists or keys"
                placeholderTextColor={c.textTertiary}
                style={[styles.searchInput, { color: c.text, fontFamily: Fonts.body }]}
                returnKeyType="search"
                accessibilityLabel="Search your library"
              />
            </View>
          ) : null}
          <View style={styles.chips}>
            <Chip label="Recent" selected={sort === 'recent'} onPress={() => setSort('recent')} small />
            <Chip label="A–Z" selected={sort === 'az'} onPress={() => setSort('az')} small />
            <Chip label="Favourites" icon="heart" selected={sort === 'favorites'} onPress={() => setSort('favorites')} small tone="coral" />
          </View>
        </View>
      ) : null}
    </View>
  );

  const empty =
    songs.length === 0 ? (
      <Animated.View entering={FadeInDown.duration(300)} style={styles.empty}>
        <Icon name="piano" size={40} color={c.textTertiary} />
        <Text variant="headline" align="center">
          Your library is empty
        </Text>
        <Text variant="callout" color="textSecondary" align="center">
          Upload a song you love, or start with the demo to see how Earworm breaks down a performance.
        </Text>
      </Animated.View>
    ) : (
      <View style={styles.empty}>
        <Text variant="callout" color="textSecondary" align="center">
          {sort === 'favorites' ? 'No favourites yet – long-press a song to add one.' : 'No songs match your search.'}
        </Text>
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Animated.FlatList
        onScroll={onScroll}
        scrollEventThrottle={16}
        data={visible}
        keyExtractor={(s) => s.id}
        ListHeaderComponent={header}
        ListHeaderComponentStyle={{ marginBottom: Spacing.md }}
        ListEmptyComponent={empty}
        contentContainerStyle={[
          styles.list,
          {
            paddingTop: insets.top + Spacing.md,
            paddingBottom: insets.bottom + 120,
          },
        ]}
        ItemSeparatorComponent={() => <View style={{ height: Spacing.sm }} />}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Animated.View layout={LinearTransition.duration(220)}>
            <SongRow song={item} onPress={() => openSong(item)} onMore={() => setMenuFor(item)} />
          </Animated.View>
        )}
      />
      <CollapsingHeader title="Library" scrollY={scrollY} collapseAt={110} />

      <Sheet visible={!!menuFor} onClose={() => setMenuFor(null)} title={menuFor?.title} subtitle={menuFor?.artist}>
        {menuFor ? (
          <>
            {menuFor.status === 'ready' ? <SheetRow icon="play" label="Open" onPress={() => (setMenuFor(null), router.push(`/song/${menuFor.id}`))} /> : null}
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
                  const ok = await exportMidi(s).catch(() => false);
                  if (!ok)
                    showToast('Sharing isn’t available on this device.', {
                      tone: 'error',
                    });
                }}
              />
            ) : null}
            {menuFor.status === 'failed' ? (
              <SheetRow icon="refresh" label="Retry transcription" onPress={() => (enqueueTranscription(menuFor.id), setMenuFor(null))} />
            ) : null}
            {menuFor.status === 'failed' && menuFor.errorDetail ? (
              <SheetRow
                icon="info"
                label="Error details"
                detail={menuFor.errorDetail}
                onPress={() => {
                  const detail = menuFor.errorDetail ?? '';
                  setMenuFor(null);
                  Alert.alert('Error details', detail, [
                    { text: 'Share', onPress: () => void Share.share({ message: `Earworm error: ${detail}` }) },
                    { text: 'OK', style: 'cancel' },
                  ]);
                }}
              />
            ) : null}
            <SheetRow
              icon="trash"
              label="Delete"
              destructive
              onPress={() => {
                const s = menuFor;
                setMenuFor(null);
                confirmDelete(s, () => showToast(`Deleted “${s.title}”`));
              }}
            />
          </>
        ) : null}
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
        <View style={{ gap: Spacing.lg, paddingBottom: Spacing.md }}>
          <TextInput
            value={renameText}
            onChangeText={setRenameText}
            autoFocus
            selectTextOnFocus
            maxLength={80}
            style={[
              styles.renameInput,
              {
                color: c.text,
                borderColor: c.border,
                backgroundColor: c.surfaceAlt,
                fontFamily: Fonts.medium,
              },
            ]}
            placeholder="Song title"
            placeholderTextColor={c.textTertiary}
            returnKeyType="done"
            onSubmitEditing={() => {
              if (renaming && renameText.trim()) updateSong(renaming.id, { title: renameText.trim() });
              setRenaming(null);
            }}
          />
          <Button
            title="Save"
            disabled={!renameText.trim()}
            onPress={() => {
              if (renaming && renameText.trim()) updateSong(renaming.id, { title: renameText.trim() });
              setRenaming(null);
            }}
          />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    paddingHorizontal: Spacing.lg,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  brandBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: {
    borderRadius: Radius.xl,
    padding: Spacing.xl,
    gap: Spacing.sm,
    overflow: 'hidden',
  },
  heroIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  demoCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  demoIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: { flexDirection: 'row', gap: Spacing.sm },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.md,
    height: 44,
  },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 0 },
  empty: {
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.xxxl,
    paddingHorizontal: Spacing.xl,
  },
  heroActions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginTop: Spacing.sm },
  renameInput: {
    height: 50,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.lg,
    fontSize: 16,
  },
});
