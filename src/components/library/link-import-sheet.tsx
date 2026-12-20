import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useColors } from '@/hooks/use-theme';
import { importFromLink, LinkImportError } from '@/services/import';

/** Paste a link to an audio/video file (direct, Dropbox or Google Drive) and import it. */
export function LinkImportSheet({ visible, onClose, onImported }: { visible: boolean; onClose: () => void; onImported: (id: string) => void }) {
  const c = useColors();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!url.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const id = await importFromLink(url);
      setUrl('');
      onImported(id);
    } catch (e) {
      setError(e instanceof LinkImportError ? e.message : 'That link couldn’t be imported.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={busy ? () => undefined : onClose} title="Import from a link" subtitle="A link that downloads an audio or video file.">
      <View style={{ gap: Spacing.md, paddingBottom: Spacing.md }}>
        <TextInput
          value={url}
          onChangeText={(t) => (setUrl(t), setError(null))}
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          inputMode="url"
          editable={!busy}
          placeholder="https://…/song.mp3"
          placeholderTextColor={c.textTertiary}
          returnKeyType="go"
          onSubmitEditing={submit}
          accessibilityLabel="Link to an audio or video file"
          style={[styles.input, { color: c.text, borderColor: error ? c.danger : c.border, backgroundColor: c.surfaceAlt, fontFamily: Fonts.medium }]}
        />
        {error ? (
          <View style={[styles.note, { backgroundColor: c.dangerSoft }]}>
            <Icon name="error" size={16} color={c.danger} />
            <Text variant="caption" style={{ flex: 1, color: c.text }}>
              {error}
            </Text>
          </View>
        ) : (
          <Text variant="caption" color="textSecondary">
            Works with direct file links, Dropbox and Google Drive share links. Streaming apps (YouTube, Spotify, Apple Music) don’t allow downloads – to bring
            in a file from another app, use Share → Earworm.
          </Text>
        )}
        <Button title={busy ? 'Downloading…' : 'Import'} icon="download" loading={busy} disabled={!url.trim()} fullWidth onPress={submit} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  input: { height: 50, borderRadius: Radius.md, borderWidth: 1, paddingHorizontal: Spacing.md, fontSize: 15 },
  note: { flexDirection: 'row', gap: 8, padding: Spacing.md, borderRadius: Radius.md, alignItems: 'flex-start' },
});
