import { isStagedChangeValid } from '../validate-change.ts';
import { tools } from './tools.ts';

process.exitCode = (await isStagedChangeValid(tools)) ? 0 : 1;
