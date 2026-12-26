import { usePots } from '#src/queries/use-queries.ts';
import { useSavePotSettings } from '#src/queries/useSavePotSettings.ts';

export function useAutoBudgetPage() {
  const { data, error } = usePots();
  const save = useSavePotSettings();
  const switchTo = (isOnNow: boolean) => {
    save.mutate({ autoBudgetOnIncome: isOnNow });
  };
  return { isOn: data?.settings.autoBudgetOnIncome === true, isReady: data !== undefined, error, switchTo };
}
