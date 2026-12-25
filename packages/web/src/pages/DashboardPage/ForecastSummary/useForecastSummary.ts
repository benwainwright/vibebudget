import { useForecast } from '#src/queries/use-queries.ts';
import { FORECAST_MONTHS } from './forecast-months.ts';

export function useForecastSummary() {
  return useForecast({ months: String(FORECAST_MONTHS) });
}
