'use client';

/**
 * Web notifications. Browsers only deliver them while Earworm is open in some tab or installed
 * and running; there is no server push, so they are used for "your song is ready" when the
 * tab is in the background.
 */
export function notificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function requestPermission(): Promise<boolean> {
  if (!notificationsSupported()) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  return (await Notification.requestPermission()) === 'granted';
}

async function show(title: string, body: string, url: string) {
  if (!notificationsSupported() || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.showNotification(title, { body, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', data: { url }, tag: url });
      return;
    }
    const n = new Notification(title, { body, icon: '/icons/icon-192.png' });
    n.onclick = () => {
      window.focus();
      window.location.href = url;
    };
  } catch {
    // Notifications are a nicety.
  }
}

export function notifyTranscriptionReady(songId: string, title: string, key?: string) {
  return show('Your song is ready', `“${title}” is transcribed${key ? ` · ${key}` : ''}. Tap to start learning.`, `/song?id=${encodeURIComponent(songId)}`);
}

export function notifyTranscriptionFailed(title: string) {
  return show('Transcription didn’t finish', `Something went wrong with “${title}”. Open Earworm to retry.`, '/');
}
