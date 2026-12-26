import type { Page } from '@playwright/test';
import { CoverageReport } from 'monocart-coverage-reports';
import { toSourceFiles } from '#scripts/e2e-coverage/src/browser-coverage.ts';
import { IS_MEASURING, REPORT_FOLDER } from '#scripts/e2e-coverage/src/recordings.ts';

export async function startMeasuring(page: Page): Promise<void> {
  if (IS_MEASURING) {
    await page.coverage.startJSCoverage({ resetOnNavigation: false });
  }
}

export async function stopMeasuring(page: Page): Promise<void> {
  if (!IS_MEASURING) {
    return;
  }
  const scripts = await page.coverage.stopJSCoverage();
  await new CoverageReport({ outputDir: REPORT_FOLDER, logging: 'error' }).add(toSourceFiles(scripts));
}
