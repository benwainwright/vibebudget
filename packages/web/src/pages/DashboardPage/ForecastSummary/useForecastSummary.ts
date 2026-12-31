import { findLoadError } from '#src/lib/find-load-error.ts';
import { useForecast } from '#src/queries/use-queries.ts';
import { FORECAST_MONTHS } from './forecast-months.ts';

export function useForecastSummary() {
  const forecast = useForecast({ months: String(FORECAST_MONTHS) });
  return { data: forecast.data, error: findLoadError(forecast) };
}
