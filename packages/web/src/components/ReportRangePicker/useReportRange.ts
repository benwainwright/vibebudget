import { useSearchParams } from 'react-router';
import { rangeFromParameters, type ReportRange, type RangePreset } from '../../lib/report-range.ts';

export function useReportRange() {
  const [parameters, setParameters] = useSearchParams();
  const range = rangeFromParameters(parameters);
  const change = (next: ReportRange | { preset: RangePreset }) => {
    const updated = new URLSearchParams(parameters);
    for (const key of ['range', 'from', 'to']) {
      updated.delete(key);
    }
    if ('preset' in next) {
      updated.set('range', next.preset);
    } else {
      updated.set('from', next.from);
      updated.set('to', next.to);
    }
    setParameters(updated, { replace: true });
  };
  return { range, change };
}
