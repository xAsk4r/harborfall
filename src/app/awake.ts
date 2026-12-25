/** Keeps the screen from going dark while people talk about a trade. Browsers without it lose nothing. */
export function stayAwake(): () => void {
  let lock: WakeLockSentinel | null = null;
  let over = false;
  const ask = async (): Promise<void> => {
    if (over || document.hidden || !('wakeLock' in navigator)) return;
    if (lock && !lock.released) return;
    try {
      const got = await navigator.wakeLock.request('screen');
      // the table may have closed while the browser was asked
      if (over) await got.release();
      else lock = got;
    } catch {
      // the battery is low, or the browser does not want to: the screen follows its own settings
    }
  };
  // a hidden page loses it, and has to ask again
  const seen = (): void => void ask();
  document.addEventListener('visibilitychange', seen);
  void ask();
  return () => {
    over = true;
    document.removeEventListener('visibilitychange', seen);
    void lock?.release().catch(() => undefined);
  };
}
