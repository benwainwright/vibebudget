interface Files {
  readonly files: readonly string[];
  readonly ran: Iterable<string>;
}

export function findMissing({ files, ran }: Files): string[] {
  const done = new Set(ran);
  return files.filter((file) => !done.has(file));
}
