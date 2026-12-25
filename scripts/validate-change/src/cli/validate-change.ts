import { isStagedChangeValid } from '#scripts/validate-change/src/validate-change.ts';
import { tools } from './tools.ts';

process.exitCode = (await isStagedChangeValid(tools)) ? 0 : 1;
