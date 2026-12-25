import { readFileSync, rmSync, statSync, utimesSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { runQuietly, type Command } from '#scripts/validate-change/src/run-command.ts';
import { watchChanges, type Ending } from '#scripts/validate-change/src/watch-changes.ts';
import { tools } from './tools.ts';

const ALIVE = 'node_modules/.cache/watch-tests';
const COMMITTING = 'node_modules/.cache/committing';
const TIME_BETWEEN_SIGNS_OF_LIFE = 5000;
const TIME_BETWEEN_COMMIT_CHECKS = 500;
const START_AGAIN = 75;

process.env['GIT_OPTIONAL_LOCKS'] = '0';

const readText = (file: string) => {
  try {
    return readFileSync(file, 'utf8').trim();
  } catch {
    return '';
  }
};

const isRunning = (processId: string) => {
  try {
    return processId !== '' && process.kill(Number(processId), 0);
  } catch {
    return false;
  }
};

const isCommitting = () => isRunning(readText(COMMITTING));
const isStillWanted = () => readText(ALIVE) === process.env['WATCHER'];

const showSignOfLife = () => {
  if (isStillWanted()) {
    utimesSync(ALIVE, new Date(), new Date());
  }
};

const runUnlessCommitting = async (command: Command) => {
  const controller = new AbortController();
  const check = setInterval(() => {
    if (isCommitting()) {
      controller.abort();
    }
  }, TIME_BETWEEN_COMMIT_CHECKS);
  const outcome = await runQuietly(command, controller.signal);
  clearInterval(check);
  return outcome;
};

const describeFile = (path: string) => {
  const stats = statSync(path, { throwIfNoEntry: false });
  return stats ? `${String(stats.mtimeMs)} ${String(stats.size)}` : 'deleted';
};

const signsOfLife = setInterval(showSignOfLife, TIME_BETWEEN_SIGNS_OF_LIFE);
const ending: Ending = await watchChanges({
  ...tools,
  runQuietly: runUnlessCommitting,
  describeFile,
  isCommitting,
  isStillWanted,
  wait,
  readClock: () => Date.now(),
});
clearInterval(signsOfLife);
if (ending === 'idle') {
  rmSync(ALIVE, { force: true });
}
process.exitCode = ending === 'outdated' ? START_AGAIN : 0;
