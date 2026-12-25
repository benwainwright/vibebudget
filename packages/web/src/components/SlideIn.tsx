import { Button, Drawer, Flex, Grid, Typography } from 'antd';
import { createContext, memo, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, matchPath, useLocation, useNavigate, type LinkProps, type Location } from 'react-router';
import { Failed } from './ErrorBoundary.tsx';

/** Whether the panel this is in has finished sliding in. */
const Settled = createContext(false);

/** Keeps showing what it last did while its panel slides away, though what it's about has been cleared by then. */
const KeptWhileClosing = memo(
  ({ children }: { open: boolean; children: ReactNode }) => children,
  (_, next) => !next.open,
);

/**
 * Anything that opens over a page: a sidebar that slides in on a wide
 * screen, and a full width sheet from the bottom on a phone, with the page
 * still showing above it. Use this for every dialog, rather than Ant
 * Design's Modal or Drawer.
 */
export function SlideIn({
  open,
  title,
  onClose,
  onClosed,
  width = 420,
  short = false,
  bodyStyle,
  children,
}: {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  /** Once it has finished sliding away. */
  onClosed?: () => void;
  /** How wide the sidebar is, on a wide screen: pixels, or a share of the screen such as '90%'. */
  width?: number | string;
  /** Only a few lines, so on a phone the sheet is no taller than what's in it. */
  short?: boolean;
  bodyStyle?: CSSProperties;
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
      size={narrow ? (short ? 'auto' : '85%') : width}
      title={
        <Typography.Title level={2} style={{ margin: 0, fontSize: 16 }}>
          <KeptWhileClosing open={open}>{title}</KeptWhileClosing>
        </Typography.Title>
      }
      // One opened from another covers it, rather than pushing it off the screen.
      push={false}
      destroyOnHidden
      // Nothing in it can be pressed again as it slides away.
      styles={{ body: bodyStyle, section: open ? undefined : { pointerEvents: 'none' } }}
    >
      <Settled.Provider value={settled}>
        <KeptWhileClosing open={open}>{children}</KeptWhileClosing>
      </Settled.Provider>
    </Drawer>
  );
}

/** Asks before doing something that's hard to undo. */
export function ConfirmPanel({
  open,
  title,
  confirmText,
  cancelText,
  danger = false,
  onConfirm,
  onClose,
  children,
}: {
  open: boolean;
  title: ReactNode;
  confirmText: string;
  cancelText: string;
  danger?: boolean;
  /** Called once it has been told to close. */
  onConfirm: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <SlideIn open={open} onClose={onClose} title={title} short>
      <Flex vertical gap={16}>
        {children && <Typography.Text>{children}</Typography.Text>}
        <Flex gap={8} justify="end">
          <Button onClick={onClose}>{cancelText}</Button>
          <Button
            type="primary"
            danger={danger}
            onClick={() => {
              onClose();
              onConfirm();
            }}
          >
            {confirmText}
          </Button>
        </Flex>
      </Flex>
    </SlideIn>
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
    onClose: () => {
      setOpen(false);
    },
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
