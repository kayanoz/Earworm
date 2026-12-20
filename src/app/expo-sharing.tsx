import { router } from 'expo-router';
import { useIncomingShare } from 'expo-sharing';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Spacing } from '@/constants/theme';
import { useColors } from '@/hooks/use-theme';
import { importFromLink, importFromUri, LinkImportError } from '@/services/import';
import { settingsStore } from '@/store/settings';

/**
 * Entry point for "Share → Earworm" from other apps (Files, WhatsApp, Telegram, browsers…).
 * expo-sharing opens `earworm://expo-sharing`; this screen imports the payload and returns to the library.
 */
export default function IncomingShareScreen() {
  const c = useColors();
  const { resolvedSharedPayloads, isResolving, error, clearSharedPayloads, refreshSharePayloads } = useIncomingShare();
  const [failure, setFailure] = useState<string | null>(null);
  // The payload set (or error) already handled. A new share while this screen is open is a new object.
  const handledFor = useRef<unknown>(null);

  // A share that arrives while Earworm is already in front doesn't change AppState, so re-read on the incoming link.
  useEffect(() => {
    const sub = Linking.addEventListener('url', () => void refreshSharePayloads());
    return () => sub.remove();
  }, [refreshSharePayloads]);

  useEffect(() => {
    if (isResolving) return;
    const current = error ?? (resolvedSharedPayloads.length ? resolvedSharedPayloads : null);
    if (!current || handledFor.current === current) return;
    handledFor.current = current;

    const finish = (message: string | null) => {
      clearSharedPayloads();
      if (message) {
        setFailure(message);
        return;
      }
      router.replace(settingsStore.get().onboarded ? '/' : '/onboarding');
    };
    if (error) {
      queueMicrotask(() => finish('Earworm couldn’t read what was shared. Try sharing the file again.'));
      return;
    }

    void (async () => {
      let imported = 0;
      let lastError: string | null = null;
      for (const p of resolvedSharedPayloads) {
        try {
          if ((p.contentType === 'audio' || p.contentType === 'video' || p.contentType === 'file') && p.contentUri) {
            await importFromUri(p.contentUri, p.originalName ?? 'Shared song', p.contentMimeType);
            imported++;
          } else if (/^https?:\/\//i.test(p.value.trim())) {
            await importFromLink(p.value.trim());
            imported++;
          } else {
            lastError = 'Share an audio or video file (or a link to one) to transcribe it.';
          }
        } catch (e) {
          console.error('[earworm] share import failed:', e);
          lastError = e instanceof LinkImportError ? e.message : 'That file couldn’t be imported. Try saving it to your phone first, then choose it from the library.';
        }
      }
      if (imported > 0) {
        showToast(imported === 1 ? 'Added – transcribing now' : `Added ${imported} songs – transcribing now`, { icon: 'sparkles', tone: 'success' });
        finish(null);
      } else finish(lastError ?? 'Nothing to import.');
    })();
  }, [resolvedSharedPayloads, isResolving, error, clearSharedPayloads]);

  // New payloads on screen take priority over an earlier failure.
  const busy = isResolving || resolvedSharedPayloads.length > 0;

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      {failure && !busy ? (
        <>
          <Icon name="error" size={36} color={c.textTertiary} />
          <Text variant="headline" align="center">
            Couldn’t import
          </Text>
          <Text variant="callout" color="textSecondary" align="center">
            {failure}
          </Text>
          <Button title="Go to library" variant="secondary" onPress={() => router.replace('/')} />
        </>
      ) : (
        <>
          <ActivityIndicator color={c.accent} />
          <Text variant="callout" color="textSecondary">
            Adding to your library…
          </Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.md, padding: Spacing.xl },
});
