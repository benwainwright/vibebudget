import { useSearchParams } from 'react-router';

const TABS = ['spending', 'payees', 'changes', 'trends', 'regular'] as const;

const without = (parameters: URLSearchParams, name: string) => new URLSearchParams([...parameters].filter(([key]) => key !== name));

export function useReportsPage() {
  const [parameters, setParameters] = useSearchParams();
  const asked = parameters.get('tab');
  const tab = TABS.find((value) => value === asked) ?? 'spending';
  const forecast = asked === 'forecast' ? `/forecast?${without(parameters, 'tab')}` : null;
  const chooseTab = (value: string) => {
    const next = new URLSearchParams(parameters);
    next.set('tab', value);
    setParameters(next);
  };
  return { tab, forecast, chooseTab };
}
