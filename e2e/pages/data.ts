import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

/** Exporting everything to a file, and importing one. */
export class DataPage extends Component {
  async goto() {
    await this.page.goto('/data');
  }

  async export() {
    const downloading = this.page.waitForEvent('download');
    await this.page.getByRole('button', { name: 'Export everything' }).click();
    return downloading;
  }

  /** Imports a file, which asks first before replacing everything. */
  async import(file: string): Promise<Locator> {
    await this.page.getByLabel('Export file').setInputFiles(file);
    await this.page.getByRole('button', { name: 'Import' }).click();
    return this.dialog('Replace everything here?');
  }
}
