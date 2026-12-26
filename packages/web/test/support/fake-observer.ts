type Report = (entries: { isIntersecting: boolean }[]) => void;

export const watchers: { report: Report; watched: Element[]; isStopped: boolean }[] = [];

export class FakeObserver {
  private readonly watcher;

  public constructor(report: Report) {
    this.watcher = { report, watched: [] as Element[], isStopped: false };
    watchers.push(this.watcher);
  }

  public observe(element: Element) {
    this.watcher.watched.push(element);
  }

  public disconnect() {
    this.watcher.isStopped = true;
  }
}
