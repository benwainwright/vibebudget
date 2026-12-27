import { onlineManager, type QueryClient } from '@tanstack/react-query';
import { keptChanges } from './kept-changes.ts';
import { didReconnect } from './reconnect.ts';

const FIRST_TRY_MS = 1000;
const TRY_EVERY_MS = 15_000;
const RECONNECT_EVENT = 'budget:reconnect';

onlineManager.setEventListener(() => undefined);

export function holdUntilSent() {
  if (!navigator.onLine || keptChanges.waiting().length > 0) {
    onlineManager.setOnline(false);
  }
}

export function reconnectNow() {
  onlineManager.setOnline(false);
  dispatchEvent(new Event(RECONNECT_EVENT));
}

function keepTrying(queryClient: QueryClient) {
  const state: { timer?: ReturnType<typeof setTimeout>; isTrying: boolean; isStopped: boolean } = {
    isTrying: false,
    isStopped: false,
  };
  const tryIn = (delay: number) => {
    clearTimeout(state.timer);
    state.timer = setTimeout(() => void tryNow(), delay);
  };
  const tryNow = async () => {
    if (state.isTrying || onlineManager.isOnline()) {
      return;
    }
    state.isTrying = true;
    const isBack = await didReconnect(queryClient);
    state.isTrying = false;
    if (!isBack && !state.isStopped) {
      tryIn(TRY_EVERY_MS);
    }
  };
  const stop = () => {
    state.isStopped = true;
    clearTimeout(state.timer);
  };
  return { tryIn, tryNow: () => void tryNow(), stop };
}

const goOffline = () => {
  onlineManager.setOnline(false);
};

export function watchConnection(queryClient: QueryClient): () => void {
  const { tryIn, tryNow, stop } = keepTrying(queryClient);
  const unsubscribe = onlineManager.subscribe((isOnline) => {
    if (!isOnline) {
      tryIn(FIRST_TRY_MS);
    }
  });
  addEventListener('offline', goOffline);
  addEventListener('online', tryNow);
  addEventListener(RECONNECT_EVENT, tryNow);
  document.addEventListener('visibilitychange', tryNow);
  holdUntilSent();
  tryNow();
  return () => {
    stop();
    unsubscribe();
    removeEventListener('offline', goOffline);
    removeEventListener('online', tryNow);
    removeEventListener(RECONNECT_EVENT, tryNow);
    document.removeEventListener('visibilitychange', tryNow);
  };
}
