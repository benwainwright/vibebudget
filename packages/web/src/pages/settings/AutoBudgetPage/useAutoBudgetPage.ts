import { findLoadError } from '#src/lib/find-load-error.ts';
import { usePots } from '#src/queries/use-queries.ts';
import { useSavePotSettings } from '#src/queries/useSavePotSettings.ts';

export function useAutoBudgetPage() {
  const pots = usePots();
  const save = useSavePotSettings();
  const switchTo = (isOnNow: boolean) => {
    save.mutate({ autoBudgetOnIncome: isOnNow });
  };
  return { isOn: pots.data?.settings.autoBudgetOnIncome, error: findLoadError(pots), switchTo, saving: save };
}
