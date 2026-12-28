import path from 'node:path';
import { BaseSequencer, type TestSpecification } from 'vitest/node';
import { shareOut } from '#scripts/share-tests/src/share-out.ts';
import { readTimes, UNIT_TIMES } from '#scripts/share-tests/src/test-times.ts';

export class TimedSequencer extends BaseSequencer {
  public override shard(specifications: TestSpecification[]): Promise<TestSpecification[]> {
    const { root, shard } = this.ctx.config;
    const nameOf = ({ moduleId }: TestSpecification) => path.relative(root, moduleId);
    const files = specifications.map((specification) => nameOf(specification));
    const shares = shareOut({ files, times: readTimes(path.join(root, UNIT_TIMES)), machines: shard?.count ?? 1 });
    const own = new Set(shares[(shard?.index ?? 1) - 1]);
    return Promise.resolve(specifications.filter((specification) => own.has(nameOf(specification))));
  }
}
