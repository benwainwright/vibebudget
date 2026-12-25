import type { ForecastEvent } from '@budget/core';
import { Tag } from 'antd';
import { money } from '../../../lib/format.ts';

interface FundingTagProperties {
  readonly event: ForecastEvent;
}

export function FundingTag({ event }: FundingTagProperties) {
  return (
    event.target !== null &&
    (event.funded as number) < -event.target && (
      <Tag color="orange">
        {money(event.funded as number)} of {money(-event.target)} funded
      </Tag>
    )
  );
}
