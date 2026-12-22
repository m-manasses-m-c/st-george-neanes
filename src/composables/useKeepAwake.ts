import { onScopeDispose, type Ref, watch } from 'vue';

// Keeps the screen on while `active` is true: through the Android app where
// it offers that, otherwise through the browser's screen wake lock.
export function useKeepAwake(active: Readonly<Ref<boolean>>) {
  let lock: WakeLockSentinel | null = null;
  let requesting = false;

  async function update() {
    if (window.AndroidDocuments?.keepScreenOn) {
      window.AndroidDocuments.keepScreenOn(active.value);
      return;
    }
    if (!active.value) {
      const held = lock;
      lock = null;
      await held?.release();
      return;
    }
    if (
      requesting ||
      (lock !== null && !lock.released) ||
      !('wakeLock' in navigator) ||
      document.visibilityState !== 'visible'
    ) {
      return;
    }
    requesting = true;
    try {
      lock = await navigator.wakeLock.request('screen');
    } catch (error) {
      // Refused, for example in battery saver mode. The screen then follows
      // the device's own timeout.
      console.warn(error);
    } finally {
      requesting = false;
    }
    if (!active.value) {
      void update();
    }
  }

  // The browser drops the lock whenever the page is hidden.
  const onVisibilityChange = () => void update();
  document.addEventListener('visibilitychange', onVisibilityChange);
  const stop = watch(active, () => void update());
  onScopeDispose(() => {
    stop();
    document.removeEventListener('visibilitychange', onVisibilityChange);
    void lock?.release();
    window.AndroidDocuments?.keepScreenOn?.(false);
  });
}
