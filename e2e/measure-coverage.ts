import type { Page } from '@playwright/test';
import { CoverageReport } from 'monocart-coverage-reports';
import { toSourceFiles } from '#scripts/e2e-coverage/src/browser-coverage.ts';
import { IS_MEASURING, REPORT_FOLDER } from '#scripts/e2e-coverage/src/recordings.ts';

declare global {
  function keepBeforeLeaving(): Promise<void>;
}

async function keepWhatRan(page: Page): Promise<void> {
  const files = toSourceFiles(await page.coverage.stopJSCoverage());
  if (files.length > 0) {
    await new CoverageReport({ outputDir: REPORT_FOLDER, logging: 'error' }).add(files);
  }
}

async function keepWhatRanAndCarryOn(page: Page): Promise<void> {
  await keepWhatRan(page);
  await page.coverage.startJSCoverage();
}

function keepWhatRanBeforeTestsLoadPages(page: Page): void {
  const goto = page.goto.bind(page);
  const reload = page.reload.bind(page);
  Object.assign(page, {
    goto: async (...options: Parameters<Page['goto']>) => {
      await keepWhatRanAndCarryOn(page);
      return goto(...options);
    },
    reload: async (...options: Parameters<Page['reload']>) => {
      await keepWhatRanAndCarryOn(page);
      return reload(...options);
    },
  });
}

function delayLeavingUntilKept(): void {
  const kept = { isDone: false };
  const leave = ({ navigationType, destination }: NavigateEvent) => {
    kept.isDone = true;
    if (navigationType === 'reload') {
      location.reload();
    } else {
      location.assign(destination.url);
    }
  };
  navigation.addEventListener('navigate', (event) => {
    const isLeaving =
      !event.destination.sameDocument && event.downloadRequest === null && event.formData === null;
    if (!isLeaving || !event.cancelable || kept.isDone) {
      return;
    }
    event.preventDefault();
    void keepBeforeLeaving().then(() => {
      leave(event);
    });
  });
}

async function keepWhatRanBeforeAppLeavesPages(page: Page): Promise<void> {
  await page.exposeFunction('keepBeforeLeaving', () => keepWhatRanAndCarryOn(page));
  await page.addInitScript(delayLeavingUntilKept);
}

export async function startMeasuring(page: Page): Promise<void> {
  if (!IS_MEASURING) {
    return;
  }
  await page.coverage.startJSCoverage();
  keepWhatRanBeforeTestsLoadPages(page);
  await keepWhatRanBeforeAppLeavesPages(page);
}

export async function stopMeasuring(page: Page): Promise<void> {
  if (IS_MEASURING) {
    await keepWhatRan(page);
  }
}
