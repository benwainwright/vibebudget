/** The app's own files that a page loads. */
const FILES = /\/assets\/[^"' )]+\.js/g;

/** Whether reloading would lose something: a field being filled in, or an open dialog or panel. */
function isBusy(): boolean {
  const field = document.activeElement;
  if (field instanceof HTMLElement && field.matches('input, textarea, select, [contenteditable]')) return true;
  return document.querySelector('.ant-drawer-open, .ant-modal-wrap:not([style*="display: none"])') !== null;
}

/**
 * Moves to the newest version of the app when you come back to it. Installed
 * on a phone, the app is kept in the background for days rather than opened
 * afresh, so it would otherwise go on running the version it was opened with.
 *
 * `running` is the path of the script this page is running. Returns a function
 * that stops watching.
 */
export function watchForUpdates(running: string, reload: () => void): () => void {
  const check = async () => {
    if (document.visibilityState !== 'visible' || isBusy()) return;
    try {
      const response = await fetch('/', { cache: 'no-store' });
      if (!response.ok) return;
      const files: string[] = (await response.text()).match(FILES) ?? [];
      // A page without the app's files is something else, such as a Wi-Fi network's sign-in page.
      if (files.length > 0 && !files.includes(running) && !isBusy()) reload();
    } catch {
      // Offline: it looks again next time.
    }
  };
  const onVisible = () => void check();
  document.addEventListener('visibilitychange', onVisible);
  return () => document.removeEventListener('visibilitychange', onVisible);
}
