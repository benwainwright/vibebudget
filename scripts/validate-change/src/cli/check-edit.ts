import path from 'node:path';
import { checkEdit } from '#scripts/validate-change/src/check-edit.ts';
import { runQuietly } from '#scripts/validate-change/src/run-command.ts';

const [file = ''] = process.argv.slice(2);
const { exitCode, report } = await checkEdit(path.relative(process.cwd(), file), runQuietly);
if (report) {
  process.stdout.write(`${report}\n`);
}
process.exitCode = exitCode;
