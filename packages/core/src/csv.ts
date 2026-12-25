const TOKENS = /"((?:[^"]|"")*)"?|,|\r\n|\r|\n|[^",\r\n]+/g;

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  for (const [part, quoted] of text.matchAll(TOKENS)) {
    if (quoted !== undefined) {
      field += quoted.replaceAll('""', '"');
    } else if (part === ',') {
      row.push(field);
      field = '';
    } else if (part.startsWith('\r') || part.startsWith('\n')) {
      rows.push([...row, field]);
      row = [];
      field = '';
    } else {
      field += part;
    }
  }
  if (field !== '' || row.length > 0) {
    rows.push([...row, field]);
  }
  return rows.filter((cells) => cells.some((cell) => cell !== ''));
}
