import { type ReactNode, type CSSProperties, useState } from 'react';
import { Grid, Drawer, Typography } from 'antd';
import { KeptWhileClosing } from './KeptWhileClosing/KeptWhileClosing.tsx';
import { definedOnly } from '@budget/core';
import { Settled } from './useSettled.ts';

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
