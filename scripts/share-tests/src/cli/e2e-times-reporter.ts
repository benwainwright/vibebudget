import path from 'node:path';
import type { FullConfig, Reporter, Suite } from '@playwright/test/reporter';
import { E2E_TIMES, writeTimes } from '#scripts/share-tests/src/test-times.ts';
import { timeFiles } from '#scripts/share-tests/src/time-files.ts';

export default class EndToEndTimesReporter implements Reporter {
  private suite: Suite | undefined;

  public onBegin(_config: FullConfig, suite: Suite) {
    this.suite = suite;
  }

  public onEnd() {
    const runs = (this.suite?.allTests() ?? []).flatMap(({ location, results }) =>
      results.map(({ startTime, duration }) => ({
        file: `e2e/${path.basename(location.file)}`,
        startedAt: startTime.getTime(),
        duration,
      })),
    );
    writeTimes(E2E_TIMES, timeFiles(runs));
  }
}
