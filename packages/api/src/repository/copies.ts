import * as schema from '../db/schema.ts';
import { type ExportFile, exportData, type ImportSummary, importData } from '../data-transfer/index.ts';
import type { Database } from '../db/client.ts';

/** Moving everything to another copy, and telling whether it has changed. */
export class CopiesStore {
  constructor(private readonly db: Database) {}

  /** The count of changes to the budget's data so far, which database triggers keep. */
  async dataVersion(): Promise<number> {
    // The migration that adds the table puts in its one row.
    const [row] = (await this.db.select({ version: schema.dataVersion.version }).from(schema.dataVersion)) as [{ version: number }];
    return row.version;
  }

  /** Everything in the app, for moving it to another copy. */
  exportAll(now: Date): Promise<ExportFile> {
    return exportData(this.db, now);
  }

  /** Replaces everything in the app with an export. */
  importAll(file: ExportFile): Promise<ImportSummary> {
    return importData(this.db, file);
  }
}
