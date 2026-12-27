import { WarningTwoTone } from '@ant-design/icons';
import { hasText, type IsoDate } from '@budget/core';
import { Flex, Typography } from 'antd';
import { formatDate } from '#src/lib/format.ts';

interface ShortWarningProperties {
  readonly shortDay: IsoDate;
  readonly emptyDay: IsoDate | null;
}

export function ShortWarning({ shortDay, emptyDay }: ShortWarningProperties) {
  return (
    <>
      <Flex gap={8} align="center">
        <WarningTwoTone aria-hidden twoToneColor={hasText(emptyDay) ? '#ff4d4f' : '#faad14'} />
        <Typography.Text strong type={hasText(emptyDay) ? 'danger' : 'warning'}>
          {hasText(emptyDay)
            ? `Money runs out on ${formatDate(emptyDay)}`
            : `You’d need money set aside for longer targets on ${formatDate(shortDay)}`}
        </Typography.Text>
      </Flex>
      {emptyDay !== null && shortDay < emptyDay && (
        <Typography.Text type="warning">
          You’d be using money set aside for longer targets from {formatDate(shortDay)}.
        </Typography.Text>
      )}
    </>
  );
}
