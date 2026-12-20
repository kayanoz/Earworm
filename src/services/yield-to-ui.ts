import { AppState } from 'react-native';

/**
 * Give the UI a frame between heavy steps of a long job.
 *
 * React Native pauses JS timers while the app is in the background (Android), so a
 * `setTimeout` here would stall a background transcription until the user came back.
 * In the background there's no UI to keep smooth, so we don't wait at all – and a wait
 * that is already pending when the app leaves the foreground resolves immediately.
 */
export function yieldToUI(ms = 0): Promise<void> {
  if (AppState.currentState !== 'active') return Promise.resolve();
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      sub.remove();
      resolve();
    };
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') finish();
    });
    const timer = setTimeout(finish, ms);
  });
}
