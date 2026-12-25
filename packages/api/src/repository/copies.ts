import * as schema from '../db/schema.ts';
import { type ExportFile, exportData, type ImportSummary, importData } from '../data-transfer/index.ts';
import type { Database } from '../db/client.ts';

export class CopiesStore {
  constructor(private readonly database: Database) {}

  async dataVersion(): Promise<number> {
    const [row] = (await this.database.select({ version: schema.dataVersion.version }).from(schema.dataVersion)) as [{ version: number }];
    return row.version;
  }

  exportAll(now: Date): Promise<ExportFile> {
    return exportData(this.database, now);
  }

  importAll(file: ExportFile): Promise<ImportSummary> {
    return importData(this.database, file);
  }
}
