import { type LinkProps, Link } from 'react-router';
import { usePanelState } from '../SlideIn/usePanelRoute.ts';

export function PanelLink(properties: Omit<LinkProps, 'state'>) {
  return <Link {...properties} state={usePanelState()} />;
}
