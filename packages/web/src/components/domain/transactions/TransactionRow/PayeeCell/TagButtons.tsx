import { TagOutlined } from '@ant-design/icons';
import { TagButton } from '#src/components/domain/transactions/TransactionRow/TagButton.tsx';
import type { PayeeCellProperties } from './PayeeCell.tsx';

type TagButtonsProperties = Readonly<Pick<PayeeCellProperties, 'transaction' | 'context'>>;

export function TagButtons({ transaction, context }: TagButtonsProperties) {
  return transaction.tags.map((name) => (
    <TagButton
      key={name}
      name={name}
      label={`Show transactions tagged ${name}`}
      color="blue"
      icon={<TagOutlined aria-hidden />}
      onPress={context.onTag}
    />
  ));
}
