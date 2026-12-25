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
  const stream = new Response(await file.arrayBuffer()).body as ReadableStream<Uint8Array>;
  const zipped = await new Response(
    stream.pipeThrough(new CompressionStream('gzip') as unknown as TransformStream<Uint8Array, Uint8Array>),
  ).blob();
  return { body: zipped, type: 'application/gzip' };
}
