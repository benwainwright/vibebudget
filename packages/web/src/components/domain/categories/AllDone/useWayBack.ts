import { usePlaceUnder } from '#src/components/core/SlideIn/usePanelRoute.ts';

export function useWayBack(): string {
  const under = usePlaceUnder();
  if (!under) {
    return 'Go to Home';
  }
  if (under.pathname.startsWith('/budget')) {
    return 'Back to Budget';
  }
  return under.pathname === '/' ? 'Back to Home' : 'Back';
}
