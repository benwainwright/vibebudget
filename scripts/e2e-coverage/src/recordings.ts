export const IS_MEASURING = process.env['E2E_COVERAGE'] === '1';

export const REPORT_FOLDER = 'e2e-coverage/report';
export const API_COVERAGE_FOLDER = 'e2e-coverage/api';
export const REQUESTS_FOLDER = 'e2e-coverage/requests';
export const SUMMARY_FILE = 'e2e-coverage/summary.md';
export const NEVER_RUN_FILE = 'e2e-coverage/never-run.txt';

const RECORDER = './scripts/e2e-coverage/src/cli/record-server.ts';

export const START_RECORDED_API = `node --import tsx --import monocart-coverage-reports/register --import ${RECORDER} packages/api/src/server.ts`;
