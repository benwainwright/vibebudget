import { isAwaited } from '#src/lib/is-awaited.ts';
import { useBankStatus, useMe } from '#src/queries/use-queries.ts';

export function useLinkBankPage() {
  const me = useMe();
  const status = useBankStatus();
  const isNeedsMonzoClient = me.data?.ownMonzoClient === false;
  return { isLoading: isAwaited(me) || isAwaited(status), isNeedsMonzoClient };
}
