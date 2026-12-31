import type { TakeFingerprint } from './fingerprint.ts';
import type { Failure, Pass } from './passed-tests.ts';

interface Reporting {
  passes: Pass[];
  takeFingerprint: TakeFingerprint;
  reported: string[];
}

export interface FailureReport {
  message: string;
  reported: string[];
}

interface CurrentFailure extends Pass {
  failure: Failure;
}

const LONGEST_OUTPUT = 4000;
const INTRO = 'The background test watcher found unit tests failing with the current changes. Fix them, or tell the user why they fail:';

const identify = ({ test, failure }: CurrentFailure) => `${test} ${String(failure.savedAt)}`;

const isCurrentFailure = (pass: Pass, takeFingerprint: TakeFingerprint): pass is CurrentFailure =>
  pass.failure !== undefined && takeFingerprint(pass) === pass.fingerprint;

const shorten = (output: string) =>
  output.length > LONGEST_OUTPUT ? `${output.slice(0, LONGEST_OUTPUT)}\n… cut short. See node_modules/.cache/watch-tests.log` : output;

const describeFailure = ({ test, failure }: CurrentFailure) => `✗ ${test}\n${shorten(failure.output)}`;

export const reportNewFailures = ({ passes, takeFingerprint, reported }: Reporting): FailureReport => {
  const fresh = passes.filter((pass) => isCurrentFailure(pass, takeFingerprint)).filter((failure) => !reported.includes(identify(failure)));
  const message = fresh.length === 0 ? '' : [INTRO, ...fresh.map((failure) => describeFailure(failure))].join('\n\n');
  return { message, reported: [...reported, ...fresh.map((failure) => identify(failure))] };
};
