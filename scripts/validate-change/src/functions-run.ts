import { isRecord } from './shapes.ts';

function listEntries(value: unknown) {
  if (!isRecord(value)) {
    throw new Error('Invalid execution counts');
  }
  return Object.entries(value);
}

function hasRunFunction(file: unknown) {
  if (!isRecord(file)) {
    throw new Error('Invalid execution counts');
  }
  return listEntries(file['f']).some(([, count]) => {
    if (typeof count !== 'number') {
      throw new TypeError('Invalid execution counts');
    }
    return count > 0;
  });
}

export function listFilesRun(coverage: unknown) {
  return listEntries(coverage)
    .filter(([, file]) => hasRunFunction(file))
    .map(([name]) => name);
}
