import { useSearchParams } from 'react-router';
import { forecastRange, type ForecastPreset } from '../../lib/forecast-range.ts';
import { Grid } from 'antd';
import { useForecast } from '../../queries/use-queries.ts';
import { type ReportRange } from '../../lib/report-range.ts';
import { type ForecastReportProperties } from './ForecastReport.tsx';

export function useForecastReport({ scenario }: ForecastReportProperties) {
  const [parameters, setParameters] = useSearchParams();
  const range = forecastRange(parameters);
  const isNarrow = Grid.useBreakpoint().sm === false;
  const report = useForecast({
    ...(range.preset ? { months: range.preset } : { from: range.from, to: range.to }),
    ...(scenario && { scenario: scenario.id }),
  });
  const data = report.data;
  const show = (next: ReportRange | { preset: ForecastPreset }) => {
    const updated = new URLSearchParams(parameters);
    for (const key of ['months', 'start', 'end']) {
      updated.delete(key);
    }
    if ('preset' in next) {
      updated.set('months', next.preset);
    } else {
      updated.set('start', next.from);
      updated.set('end', next.to);
    }
    setParameters(updated, { replace: true });
  };
  return { range, isNarrow, report, data, show };
}
