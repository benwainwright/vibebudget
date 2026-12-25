import { type PayeeSummary, MAX_TAGS } from '@budget/core';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { updateList } from '../../../cache/lists.ts';
import { Select } from 'antd';
import { tidyTags } from '../../../components/EditTransactionForm/tidy-tags.ts';

export function PayeeTags({ payee, known, autoFocus }: { payee: PayeeSummary; known: string[]; autoFocus: boolean }) {
  const save = useOptimistic({
    mutationFn: (tags: string[]) => unwrap(client.payees.tags.$put({ json: { payee: payee.name, tags } })),
    affects: [['payees'], ['transactions']],
    update: (queryClient, tags) => {
      updateList<PayeeSummary>({
        queryClient,
        queryKey: ['payees'],
        change: (list) => list.map((other) => (other.name === payee.name ? { ...other, tags } : other)),
      });
    },
  });
  return (
    <Select
      aria-label={`Tags for ${payee.name}`}
      mode="tags"
      autoFocus={autoFocus}
      size="small"
      variant="borderless"
      tokenSeparators={[',']}
      placeholder="Add tags"
      options={known.map((tag) => ({ value: tag, label: tag }))}
      value={payee.tags}
      onChange={(value: string[]) => {
        save.mutate(tidyTags(value));
      }}
      maxCount={MAX_TAGS}
      style={{ minWidth: 160 }}
    />
  );
}
