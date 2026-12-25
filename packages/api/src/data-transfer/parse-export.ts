import { z } from 'zod';
import { BadRequestError } from '#src/errors.ts';
import { EXPORT_FORMAT, EXPORT_VERSION, TABLES, type ExportFile, type TableName } from './tables.ts';

const rows = z.array(z.record(z.string(), z.unknown())).default([]);
const tables = Object.fromEntries(Object.keys(TABLES).map((name) => [name, rows])) as Record<TableName, typeof rows>;
const exportFileSchema = z.object({
  format: z.literal(EXPORT_FORMAT, { error: 'This isn’t a Budget export file' }),
  version: z.number().int().max(EXPORT_VERSION, 'This file is from a newer version of the app. Update this copy first.'),
  exportedAt: z.string(),
  tables: z.object(tables),
});

export function parseExport(text: string): ExportFile {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new BadRequestError('This file isn’t valid JSON. Choose the file the export made.');
  }
  const parsed = exportFileSchema.safeParse(json);
  if (!parsed.success) {
    throw new BadRequestError(parsed.error.issues[0]?.message as string);
  }
  return parsed.data;
}
