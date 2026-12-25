import * as schema from '../db/schema.ts';
import type { ExportFile, ImportSummary } from '../data-transfer/tables.ts';
import { exportData } from '../data-transfer/export-data.ts';
import { importData } from '../data-transfer/import-data.ts';
import type { Database } from '../db/client.ts';

export class CopiesStore {
  public constructor(private readonly database: Database) {}

  public async dataVersion(): Promise<number> {
    const [row] = (await this.database.select({ version: schema.dataVersion.version }).from(schema.dataVersion)) as [{ version: number }];
    return row.version;
  }

  public exportAll(now: Date): Promise<ExportFile> {
    return exportData(this.database, now);
  }

  public importAll(file: ExportFile): Promise<ImportSummary> {
    return importData(this.database, file);
  }
}
