const FILES = /\/assets\/[^"' )]+\.js/g;

function isBusy(): boolean {
  const field = document.activeElement;
  const isTyping =
    field instanceof HTMLElement && field.matches('input, textarea, select, [contenteditable]');
  return isTyping || document.querySelector('.ant-drawer-open') !== null;
}

async function fetchNewestPageOrNothingWhenOffline(): Promise<string> {
  try {
    const response = await fetch('/', { cache: 'no-store' });
    return response.ok ? await response.text() : '';
  } catch {
    return '';
  }
}

export function watchForUpdates(running: string, reload: () => void): () => void {
  const check = async () => {
    if (document.visibilityState !== 'visible' || isBusy()) {
      return;
    }
    const page = await fetchNewestPageOrNothingWhenOffline();
    const files: string[] = page.match(FILES) ?? [];
    if (files.length > 0 && !files.includes(running) && !isBusy()) {
      reload();
    }
  };
  const onVisible = () => void check();
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    document.removeEventListener('visibilitychange', onVisible);
  };
}
