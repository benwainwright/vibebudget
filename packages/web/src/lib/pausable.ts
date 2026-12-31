export interface Pausable {
  readonly pause: () => void;
  readonly resume: () => void;
  readonly stop: () => void;
}

export function buildPausable(then: () => void, ms: number): Pausable {
  let left = ms;
  let startedAt = Date.now();
  let timer: ReturnType<typeof setTimeout> | null = setTimeout(then, ms);
  let isStopped = false;
  const pause = () => {
    if (timer === null) {
      return;
    }
    clearTimeout(timer);
    timer = null;
    left -= Date.now() - startedAt;
  };
  const resume = () => {
    if (timer !== null || isStopped) {
      return;
    }
    startedAt = Date.now();
    timer = setTimeout(then, left);
  };
  const stop = () => {
    isStopped = true;
    pause();
  };
  return { pause, resume, stop };
}
