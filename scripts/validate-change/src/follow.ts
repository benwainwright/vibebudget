export const follow = (starts: string[], findNext: (file: string) => string[]): string[] => {
  const reached = new Set<string>();
  const isNew = (file: string) => !reached.has(file);
  let waiting = new Set(starts);
  while (waiting.size > 0) {
    for (const file of waiting) {
      reached.add(file);
    }
    waiting = new Set([...waiting].flatMap((file) => findNext(file)).filter((file) => isNew(file)));
  }
  return [...reached];
};
