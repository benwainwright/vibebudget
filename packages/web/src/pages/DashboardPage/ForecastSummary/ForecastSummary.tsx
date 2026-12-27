import { Loading } from '#src/components/core/Loading.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Flex } from 'antd';
import { Link } from 'react-router';
import { BalanceVerdict } from './BalanceVerdict.tsx';
import { FORECAST_MONTHS } from './forecast-months.ts';
import { LowestNote } from './LowestNote.tsx';
import { ShortWarning } from './ShortWarning.tsx';
import { useForecastSummary } from './useForecastSummary.ts';

export function ForecastSummary() {
  const { data, error } = useForecastSummary();
  if (error) {
    return <LoadFailed what="the forecast" />;
  }
  if (!data) {
    return <Loading rows={1} />;
  }
  return (
    <Flex vertical gap={6} data-testid="forecast-summary">
      <BalanceVerdict funding={data.funding} />
      {data.firstShortDay !== null && (
        <ShortWarning shortDay={data.firstShortDay} emptyDay={data.firstEmptyDay} />
      )}
      <LowestNote lowest={data.lowest} />
      <Link to={`/forecast?months=${String(FORECAST_MONTHS)}`}>See the forecast</Link>
    </Flex>
  );
}
