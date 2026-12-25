import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { quietly } from '#src/lib/quietly.ts';
import { forecastRange, type ForecastPreset } from '#src/lib/forecast-range.ts';
import { useForecast } from '#src/queries/use-queries.ts';
import { type ReportRange } from '#src/lib/report-range.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import { type ForecastReportProperties } from './ForecastReport.tsx';
import { loadCharts } from './load-charts.ts';

export function useForecastReport({ scenario }: ForecastReportProperties) {
  const [parameters, setParameters] = useSearchParams();
  const range = forecastRange(parameters);
  const isNarrow = !useIsAtLeast('sm');
  const report = useForecast({
    ...(range.preset ? { months: range.preset } : { from: range.from, to: range.to }),
    ...(scenario && { scenario: scenario.id }),
  });
  useEffect(() => {
    void quietly(loadCharts());
  }, []);
  const { data } = report;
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
  return { range, isNarrow, report, data, isUpdating: report.isFetching, show };
}
