import { text } from 'node:stream/consumers';
import { describeBranchPushes, findBranchPushes } from '#scripts/validate-change/src/only-main.ts';

const branches = findBranchPushes(await text(process.stdin));
if (branches.length > 0) {
  process.stderr.write(`${describeBranchPushes(branches)}\n`);
  process.exitCode = 1;
}
