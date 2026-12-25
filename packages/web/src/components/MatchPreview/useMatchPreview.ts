import { useMutation } from '@tanstack/react-query';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { type MatchPreviewProperties } from './MatchPreview.tsx';

export function useMatchPreview({ query }: MatchPreviewProperties) {
  const preview = useMutation({
    mutationFn: (input: string) => unwrap(client.rules.preview.$post({ json: { query: input } })),
  });
  const result = preview.variables === query ? preview.data : undefined;
  return { preview, result };
}
