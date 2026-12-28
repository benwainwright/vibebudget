import path from 'node:path';
import type { Reporter, TestModule, Vitest } from 'vitest/node';
import { findMissing } from '#scripts/share-tests/src/find-missing.ts';
import { UNIT_TIMES, writeTimes } from '#scripts/share-tests/src/test-times.ts';

function timeOf(module: TestModule): number {
  const { environmentSetupDuration, prepareDuration, collectDuration, setupDuration, duration } = module.diagnostic();
  return environmentSetupDuration + prepareDuration + collectDuration + setupDuration + duration;
}

export default class UnitTimesReporter implements Reporter {
  private vitest: Vitest | undefined;

  public onInit(vitest: Vitest) {
    this.vitest = vitest;
  }

  public async onTestRunEnd(modules: readonly TestModule[]) {
    const root = this.vitest?.config.root ?? process.cwd();
    const nameOf = ({ moduleId }: { moduleId: string }) => path.relative(root, moduleId);
    const times = new Map(modules.map((module) => [nameOf(module), timeOf(module)]));
    const every = (await this.vitest?.globTestSpecifications()) ?? [];
    const missing = findMissing({ files: every.map((file) => nameOf(file)), ran: times.keys() });
    if (missing.length > 0) {
      process.stderr.write(`These test files didn’t run on any machine:\n${missing.join('\n')}\n`);
      process.exitCode = 1;
    }
    writeTimes(path.join(root, UNIT_TIMES), times);
  }
}
