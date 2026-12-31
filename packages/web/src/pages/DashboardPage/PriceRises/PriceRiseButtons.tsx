import { Button, Flex } from 'antd';
import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import type { Risen, usePriceRises } from './usePriceRises.ts';

export type PriceRiseButtonsProperties = Readonly<Pick<ReturnType<typeof usePriceRises>, 'accept' | 'dismiss'> & { item: Risen }>;

export function PriceRiseButtons({ item, accept, dismiss }: PriceRiseButtonsProperties) {
  return (
    <Flex gap={4}>
      <Button
        size="small"
        type="primary"
        onClick={() => {
          accept(item);
        }}
      >
        Update amount<SpokenOnly> of {item.series.name}</SpokenOnly>
      </Button>
      <Button
        size="small"
        onClick={() => {
          dismiss(item);
        }}
      >
        Dismiss<SpokenOnly> {item.series.name}</SpokenOnly>
      </Button>
    </Flex>
  );
}
