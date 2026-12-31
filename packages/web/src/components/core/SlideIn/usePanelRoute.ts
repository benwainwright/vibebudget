import { readProperty } from '@budget/core';
import { type Location, useLocation, matchPath, useNavigate } from 'react-router';
import { PANEL_PATHS, HOME } from './panel-paths.ts';
import { useState } from 'react';

type Place = Pick<Location, 'pathname' | 'search' | 'hash'>;

interface PanelState {
  under: Place;
}

const isPlace = (value: unknown): value is Place =>
  ['pathname', 'search', 'hash'].every((part) => typeof readProperty(value, part) === 'string');

const findPlaceUnder = ({ state }: Location<unknown>): Place | null => {
  const under = readProperty(state, 'under');
  return isPlace(under) ? under : null;
};

export const usePlaceUnder = () => findPlaceUnder(useLocation());

export function usePageLocation() {
  const location = useLocation();
  const isPanel = Object.values(PANEL_PATHS).some((path) => matchPath(path, location.pathname));
  return isPanel ? (findPlaceUnder(location) ?? HOME) : location;
}

export function usePanelState(): PanelState {
  const { pathname, search, hash } = useLocation();
  return { under: { pathname, search, hash } };
}

export function useRoutePanel() {
  const [open, setOpen] = useState(true);
  const navigate = useNavigate();
  const under = findPlaceUnder(useLocation());
  return {
    open,
    onClose: () => {
      setOpen(false);
    },
    onClosed: () => void (under ? navigate(-1) : navigate('/', { replace: true })),
  };
}
