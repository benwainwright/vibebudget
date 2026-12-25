import { type Location, useLocation, matchPath, useNavigate } from 'react-router';
import { PANEL_PATHS, HOME } from './panel-paths.ts';
import { useState } from 'react';

interface PanelState {
  under?: Pick<Location, 'pathname' | 'search' | 'hash'>;
}

export function usePageLocation() {
  const location = useLocation();
  const isPanel = Object.values(PANEL_PATHS).some((path) => matchPath(path, location.pathname));
  return isPanel ? ((location.state as PanelState | null)?.under ?? HOME) : location;
}

export function usePanelState(): PanelState {
  const { pathname, search, hash } = useLocation();
  return { under: { pathname, search, hash } };
}

export function useRoutePanel() {
  const [open, setOpen] = useState(true);
  const navigate = useNavigate();
  const state = useLocation().state as PanelState | null;
  return {
    open,
    onClose: () => {
      setOpen(false);
    },
    onClosed: () => void (state?.under ? navigate(-1) : navigate('/', { replace: true })),
  };
}
