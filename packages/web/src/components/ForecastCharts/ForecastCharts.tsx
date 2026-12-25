import type { Forecast } from '@budget/core';
import { BalanceChart } from './BalanceChart/BalanceChart.tsx';
import { LowestChart } from './LowestChart/LowestChart.tsx';
import { AgeChart } from './AgeChart/AgeChart.tsx';

interface ForecastChartsProperties {
  readonly forecast: Forecast;
}

export default function ForecastCharts({ forecast }: ForecastChartsProperties) {
  return (
    <>
      <BalanceChart forecast={forecast} />
      <LowestChart forecast={forecast} />
      <AgeChart forecast={forecast} />
    </>
  );
}
