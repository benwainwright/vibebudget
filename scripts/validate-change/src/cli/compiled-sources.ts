import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const FOLDER = path.resolve('node_modules/.cache/compiled-sources');
const KEY_LENGTH = 64;

const COMPILER = createHash('sha256')
  .update(readFileSync('package-lock.json'))
  .update(readFileSync(new URL('test-recorder.ts', import.meta.url)))
  .digest('hex');

interface Source {
  file: string;
  contents: string;
  kind: string;
}

function readSaved(saved: string) {
  try {
    return readFileSync(saved, 'utf8');
  } catch {
    return '';
  }
}

function save(saved: string, contents: string) {
  const unfinished = `${saved}.${String(process.pid)}`;
  writeFileSync(unfinished, contents);
  renameSync(unfinished, saved);
}

export function compileOnce({ file, contents, kind }: Source, compile: () => string) {
  const saved = path.join(FOLDER, `${kind}-${encodeURIComponent(file)}`);
  const key = createHash('sha256').update(COMPILER).update(contents).digest('hex');
  const last = readSaved(saved);
  if (last.startsWith(key)) {
    return last.slice(KEY_LENGTH);
  }
  const compiled = compile();
  mkdirSync(FOLDER, { recursive: true });
  save(saved, key + compiled);
  return compiled;
}
