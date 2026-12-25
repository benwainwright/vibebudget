import { haveChangesPassedTests } from '../test-changes.ts';
import { tools } from './tools.ts';

process.exitCode = (await haveChangesPassedTests(tools)) ? 0 : 1;
