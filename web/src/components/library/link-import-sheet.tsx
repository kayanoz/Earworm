'use client';

import { useEffect, useRef, useState } from 'react';

import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { importFromLink, LinkImportError } from '@/services/import';

/** Paste a link to an audio/video file (direct, Dropbox or Google Drive) and import it. */
export function LinkImportSheet({ visible, onClose, onImported }: { visible: boolean; onClose: () => void; onImported: (id: string) => void }) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => inputRef.current?.focus(), 260);
    return () => clearTimeout(t);
  }, [visible]);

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
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: Spacing.md, paddingBottom: Spacing.md }}
      >
        <input
          ref={inputRef}
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setError(null);
          }}
          type="url"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          disabled={busy}
          placeholder="https://…/song.mp3"
          aria-label="Link to an audio or video file"
          style={{
            height: 50,
            borderRadius: Radius.md,
            border: `1px solid ${error ? 'var(--danger)' : 'var(--border)'}`,
            background: 'var(--surfaceAlt)',
            padding: `0 ${Spacing.md}px`,
            fontSize: 16,
            fontFamily: Fonts.medium,
            fontWeight: 500,
            color: 'var(--text)',
            outline: 'none',
            width: '100%',
          }}
        />
        {error ? (
          <div style={{ display: 'flex', flexDirection: 'row', gap: 8, padding: Spacing.md, borderRadius: Radius.md, alignItems: 'flex-start', background: 'var(--dangerSoft)' }}>
            <Icon name="error" size={16} color="var(--danger)" />
            <Text variant="caption" style={{ flex: 1 }}>
              {error}
            </Text>
          </div>
        ) : (
          <Text variant="caption" color="textSecondary">
            Works with direct file links, Dropbox and Google Drive share links, as long as the site allows browser downloads. Streaming apps (YouTube, Spotify,
            Apple Music) don’t allow downloads – save the file to your device first, then use Choose files.
          </Text>
        )}
        <Button type="submit" title={busy ? 'Downloading…' : 'Import'} icon="download" loading={busy} disabled={!url.trim()} fullWidth />
      </form>
    </Sheet>
  );
}
