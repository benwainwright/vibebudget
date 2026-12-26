import { findSourceFile } from './measured-files.ts';

const INLINE_SOURCE_MAP = /\/\/# sourceMappingURL=data:application\/json;base64,([\w+/=]+)\s*$/;

interface Script {
  url: string;
  source?: string;
}

function readSourceMap(source: string): object | undefined {
  const encoded = INLINE_SOURCE_MAP.exec(source)?.[1];
  if (encoded === undefined) {
    return undefined;
  }
  const map: unknown = JSON.parse(Buffer.from(encoded, 'base64').toString());
  return typeof map === 'object' && map !== null ? map : undefined;
}

type SourceFile<Entry> = Entry & { sourceMap: object };

export function toSourceFiles<Entry extends Script>(scripts: Entry[]): SourceFile<Entry>[] {
  const files: SourceFile<Entry>[] = [];
  for (const script of scripts) {
    const file = findSourceFile(script.url);
    const sourceMap = readSourceMap(script.source ?? '');
    if (file !== undefined && sourceMap !== undefined) {
      files.push({ ...script, url: file, sourceMap: { ...sourceMap, sources: [file] } });
    }
  }
  return files;
}
