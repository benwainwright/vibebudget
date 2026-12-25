import { useMe } from '../../../queries/use-queries.ts';

export function useAccountPage() {
  const me = useMe();
  return { me };
}
