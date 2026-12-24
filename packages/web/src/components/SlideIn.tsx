import { Drawer, Grid, Typography, type DrawerProps } from 'antd';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, matchPath, useLocation, useNavigate, type LinkProps, type Location } from 'react-router';
import { Failed } from './ErrorBoundary.tsx';

/** Whether the panel this is in has finished sliding in. */
const Settled = createContext(false);

/**
 * An editor that slides in over the page it was opened from: a sidebar on a
 * wide screen, and a full width sheet from the bottom on a phone, with the
 * page still showing above it.
 */
export function SlideIn({
  open,
  title,
  onClose,
  onClosed,
  width = 420,
  styles,
  children,
}: {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  /** Once it has finished sliding away. */
  onClosed?: () => void;
  /** How wide the sidebar is, on a wide screen. */
  width?: number;
  styles?: DrawerProps['styles'];
  children: ReactNode;
}) {
  const [settled, setSettled] = useState(false);
  const narrow = Grid.useBreakpoint().md === false;
  return (
    <Drawer
      open={open}
      onClose={onClose}
      afterOpenChange={(opened) => {
        setSettled(opened);
        if (!opened) onClosed?.();
      }}
      placement={narrow ? 'bottom' : 'right'}
      size={narrow ? '85%' : width}
      title={
        <Typography.Title level={2} style={{ margin: 0, fontSize: 16 }}>
          {title}
        </Typography.Title>
      }
      // One opened from another covers it, rather than pushing it off the screen.
      push={false}
      destroyOnHidden
      styles={styles}
    >
      <Settled.Provider value={settled}>{children}</Settled.Provider>
    </Drawer>
  );
}

/**
 * Puts the cursor in the field inside once the panel has finished sliding in.
 * An iPhone scrolls the page to reach a field that takes focus while it's
 * still off the screen, so in a panel use this rather than autoFocus.
 */
export function FocusOnceOpen({ children }: { children: ReactNode }) {
  const settled = useContext(Settled);
  const field = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (settled) field.current?.querySelector('input')?.focus({ preventScroll: true });
  }, [settled]);
  return <div ref={field}>{children}</div>;
}

/** The addresses that slide in over the page they were opened from, instead of replacing it. */
export const PANEL_PATHS = { cover: '/cover/:categoryId', move: '/move/:categoryId', categorise: '/categorise/:key?', add: '/add' };

const HOME = { pathname: '/', search: '', hash: '' };

/** What a link to a panel remembers: the page to keep showing under it. */
interface PanelState {
  under?: Pick<Location, 'pathname' | 'search' | 'hash'>;
}

/** The page to show: the one the address names, or the one under the panel it names. Opened straight from its address, that's Home. */
export function usePageLocation() {
  const location = useLocation();
  const isPanel = Object.values(PANEL_PATHS).some((path) => matchPath(path, location.pathname));
  return isPanel ? ((location.state as PanelState | null)?.under ?? HOME) : location;
}

/** What to pass when going to a panel, so this page stays under it. */
export function usePanelState(): PanelState {
  const { pathname, search, hash } = useLocation();
  return { under: { pathname, search, hash } };
}

/** A link that opens a panel over this page. */
export function PanelLink(props: Omit<LinkProps, 'state'>) {
  return <Link {...props} state={usePanelState()} />;
}

/**
 * For a panel with its own address: props for its SlideIn. Closing it slides
 * it away, then goes back to the page under it, as the back button does.
 */
export function useRoutePanel() {
  const [open, setOpen] = useState(true);
  const navigate = useNavigate();
  const state = useLocation().state as PanelState | null;
  return {
    open,
    onClose: () => setOpen(false),
    onClosed: () => void (state?.under ? navigate(-1) : navigate('/', { replace: true })),
  };
}

/** Shown in place of a panel that failed to draw. */
export function FailedPanel() {
  return (
    <SlideIn {...useRoutePanel()} title="Something went wrong">
      <Failed title="This couldn’t be shown" />
    </SlideIn>
  );
}
