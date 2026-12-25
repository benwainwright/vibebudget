import type { Forecast } from '@budget/core';
import { BalanceChart } from './BalanceChart/BalanceChart.tsx';
import { LowestChart } from './LowestChart/LowestChart.tsx';
import { AgeChart } from './AgeChart/AgeChart.tsx';

export default function ForecastCharts({ forecast }: { forecast: Forecast }) {
  return (
    <>
      <BalanceChart forecast={forecast} />
      <LowestChart forecast={forecast} />
      <AgeChart forecast={forecast} />
    </>
  );
}
