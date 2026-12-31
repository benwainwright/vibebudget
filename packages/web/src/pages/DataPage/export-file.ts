import { requirePresent } from '@budget/core';
export const download = {
  save(text: string, filename: string) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  },
};

export async function packFile(file: Blob): Promise<{ body: Blob; type: string }> {
  if (typeof CompressionStream === 'undefined') {
    return { body: file, type: 'application/json' };
  }
  const stream = requirePresent(new Response(await file.arrayBuffer()).body);
  const zipped = await new Response(stream.pipeThrough(new CompressionStream('gzip'))).blob();
  return { body: zipped, type: 'application/gzip' };
}
