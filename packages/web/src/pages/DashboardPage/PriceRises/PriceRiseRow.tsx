import { Flex, Typography } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { formatDate, formatMoneyAmount } from '#src/lib/format.ts';
import { PriceRiseButtons, type PriceRiseButtonsProperties } from './PriceRiseButtons.tsx';

export function PriceRiseRow({ item, accept, dismiss }: PriceRiseButtonsProperties) {
  const { series, rise } = item;
  return (
    <Flex component="li" vertical gap={8} data-testid={`price-${series.name}`}>
      <Flex vertical gap={2}>
        <Typography.Text>
          <strong>{series.name}</strong> went from {formatMoneyAmount(-rise.was)} to {formatMoneyAmount(-rise.now)}
        </Typography.Text>
        <Muted small>
          {formatMoneyAmount(rise.yearly)} more a year. First paid on {formatDate(rise.since)}.
        </Muted>
      </Flex>
      <PriceRiseButtons item={item} accept={accept} dismiss={dismiss} />
    </Flex>
  );
}
