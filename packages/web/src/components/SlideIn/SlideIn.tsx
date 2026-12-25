import { Panel, type PanelProperties } from './Panel.tsx';
import { useHasBeenOpen } from './useHasBeenOpen.ts';

export function SlideIn(properties: PanelProperties) {
  const hasBeenOpen = useHasBeenOpen(properties.open);
  return hasBeenOpen && <Panel {...properties} />;
}
