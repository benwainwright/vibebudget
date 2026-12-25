import { useMe } from '#src/queries/use-queries.ts';

export function useAccountPage() {
  const me = useMe();
  return { me };
}
