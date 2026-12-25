import { SlideIn } from '../SlideIn/SlideIn.tsx';
import { useRoutePanel } from '../SlideIn/usePanelRoute.ts';
import { Failed } from '../Failed/Failed.tsx';

export function FailedPanel() {
  return (
    <SlideIn {...useRoutePanel()} title="Something went wrong">
      <Failed title="This couldn’t be shown" />
    </SlideIn>
  );
}
