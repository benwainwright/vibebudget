import { definedOnly } from '@budget/core';
import { Button, Drawer, Flex, Grid, Typography } from 'antd';
import { createContext, memo, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, matchPath, useLocation, useNavigate, type LinkProps, type Location } from 'react-router';
import { Failed } from './ErrorBoundary.tsx';

const Settled = createContext(false);

const KeptWhileClosing = memo(
  ({ children }: { open: boolean; children: ReactNode }) => children,
  (_item, next) => !next.open,
);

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
  onClosed?: () => void;
  width?: number | string;
  short?: boolean;
  bodyStyle?: CSSProperties;
  children: ReactNode;
}) {
  const [settled, setSettled] = useState(false);
  const isNarrow = Grid.useBreakpoint().md === false;
  return (
    <Drawer
      open={open}
      onClose={onClose}
      afterOpenChange={(opened) => {
        setSettled(opened);
        if (!opened) onClosed?.();
      }}
      placement={isNarrow ? 'bottom' : 'right'}
      size={isNarrow ? (short ? 'auto' : '85%') : width}
      title={
        <Typography.Title level={2} style={{ margin: 0, fontSize: 16 }}>
          <KeptWhileClosing open={open}>{title}</KeptWhileClosing>
        </Typography.Title>
      }
      push={false}
      destroyOnHidden
      styles={definedOnly({ body: bodyStyle, section: open ? undefined : ({ pointerEvents: 'none' } as const) })}
    >
      <Settled.Provider value={settled}>
        <KeptWhileClosing open={open}>{children}</KeptWhileClosing>
      </Settled.Provider>
    </Drawer>
  );
}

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

export function FocusOnceOpen({ children }: { children: ReactNode }) {
  const isSettled = useContext(Settled);
  const field = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isSettled) field.current?.querySelector('input')?.focus({ preventScroll: true });
  }, [isSettled]);
  return <div ref={field}>{children}</div>;
}

export const PANEL_PATHS = { cover: '/cover/:categoryId', move: '/move/:categoryId', categorise: '/categorise/:key?', add: '/add' };

const HOME = { pathname: '/', search: '', hash: '' };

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

export function PanelLink(properties: Omit<LinkProps, 'state'>) {
  return <Link {...properties} state={usePanelState()} />;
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

export function FailedPanel() {
  return (
    <SlideIn {...useRoutePanel()} title="Something went wrong">
      <Failed title="This couldn’t be shown" />
    </SlideIn>
  );
}
