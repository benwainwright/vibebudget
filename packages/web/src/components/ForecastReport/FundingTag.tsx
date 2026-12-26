import { required } from '@budget/core';
import type { ForecastEvent } from '@budget/core';
import { Tag } from 'antd';
import { money } from '#src/lib/format.ts';

interface FundingTagProperties {
  readonly event: ForecastEvent;
}

export function FundingTag({ event }: FundingTagProperties) {
  return (
    event.target !== null &&
    required(event.funded) < -event.target && (
      <Tag color="orange">
        {money(required(event.funded))} of {money(-event.target)} funded
      </Tag>
    )
  );
}
