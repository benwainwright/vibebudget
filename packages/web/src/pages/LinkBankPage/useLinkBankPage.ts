import { useMe } from '../../queries/use-queries.ts';

export function useLinkBankPage() {
  const me = useMe();
  const isNeedsMonzoClient = me.data?.ownMonzoClient === false;
  return { me, isNeedsMonzoClient };
}
