import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

interface EarwormWorkNative {
  update(title: string, text: string, progress: number): boolean;
  stop(): void;
}

// Android only: iOS gives apps a short background window instead of foreground services.
const native = Platform.OS === 'android' ? requireOptionalNativeModule<EarwormWorkNative>('EarwormWork') : null;

/** Keep transcription running in the background, with a progress notification. No-op where unsupported. */
export const backgroundWork = {
  update(title: string, text: string, progress: number | null) {
    try {
      native?.update(title, text, progress == null ? -1 : Math.max(0, Math.min(100, Math.round(progress))));
    } catch {
      // Never let the notification break a transcription.
    }
  },
  stop() {
    try {
      native?.stop();
    } catch {
      // ignore
    }
  },
};
