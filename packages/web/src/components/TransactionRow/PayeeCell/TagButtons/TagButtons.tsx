import { Flex, Tag } from 'antd';
import { PlainButton } from '../../../PlainButton/PlainButton.tsx';
import { TagOutlined } from '@ant-design/icons';
import type { PayeeCellProperties } from '../PayeeCell.tsx';

type TagButtonsProperties = Readonly<Pick<PayeeCellProperties, 'transaction' | 'context'>>;

export function TagButtons({ transaction, context }: TagButtonsProperties) {
  return (
    transaction.tags.length > 0 && (
      <Flex gap={4} wrap style={{ marginTop: 2 }}>
        {transaction.tags.map((name) => (
          <PlainButton
            key={name}
            aria-label={`Show transactions tagged ${name}`}
            onClick={() => {
              context.onTag(name);
            }}
          >
            <Tag color="blue" icon={<TagOutlined aria-hidden />} style={{ cursor: 'pointer' }}>
              {name}
            </Tag>
          </PlainButton>
        ))}
      </Flex>
    )
  );
}
