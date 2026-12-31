import { requirePresent } from '@budget/core';
import * as schema from '#src/db/schema.ts';
import type { ExportFile, ImportSummary } from '#src/data-transfer/tables.ts';
import { exportData } from '#src/data-transfer/export-data.ts';
import { importData } from '#src/data-transfer/import-data.ts';
import type { Database } from '#src/db/client.ts';

export class CopiesStore {
  public constructor(private readonly database: Database) {}

  public async getDataVersion(): Promise<number> {
    const [row] = await this.database.select({ version: schema.dataVersion.version }).from(schema.dataVersion);
    return requirePresent(row).version;
  }

  public async listRevisions(sources: readonly string[]): Promise<number[]> {
    const [row] = await this.database.select({ revisions: schema.dataVersion.revisions }).from(schema.dataVersion);
    const { revisions } = requirePresent(row);
    const bySource = new Map(Object.entries(revisions));
    return sources.map((source) => bySource.get(source) ?? 0);
  }

  public exportAll(now: Date): Promise<ExportFile> {
    return exportData(this.database, now);
  }

  public importAll(file: ExportFile): Promise<ImportSummary> {
    return importData(this.database, file);
  }
}
