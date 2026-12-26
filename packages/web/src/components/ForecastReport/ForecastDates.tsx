import { Flex } from 'antd';
import { HowThisWorks } from '#src/components/HowThisWorks/HowThisWorks.tsx';
import { DatesFields } from '#src/components/DatesFields.tsx';
import { FORECAST_PRESETS, lastForecastDay } from '#src/lib/forecast-range.ts';
import { toIsoDate } from '@budget/core';
import type { useForecastReport } from './useForecastReport.ts';

type ForecastDatesProperties = Readonly<Pick<ReturnType<typeof useForecastReport>, 'range' | 'show'>>;

export function ForecastDates({ range, show }: ForecastDatesProperties) {
  return (
    <Flex justify="space-between" align="center" gap={12} wrap>
      <HowThisWorks>
        What you’d have on hand each day if every scheduled payment in and out happens on time, each income is shared out with auto budget
        when it comes in, and each target spends as much as it has by the day it’s due. Longer targets put away their share each month,
        which counts as spent, so the target itself falling due isn’t listed.
      </HowThisWorks>
      <Flex gap={8} align="center" wrap>
        <DatesFields range={range} presets={FORECAST_PRESETS} onChange={show} first={toIsoDate(new Date())} last={lastForecastDay()} />
      </Flex>
    </Flex>
  );
}
