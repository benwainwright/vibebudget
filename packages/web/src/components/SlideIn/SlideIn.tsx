import { type ReactNode, type CSSProperties } from 'react';
import { Drawer, Typography } from 'antd';
import { KeptWhileClosing } from './KeptWhileClosing/KeptWhileClosing.tsx';
import { definedOnly } from '@budget/core';
import { Settled } from './useSettled.ts';
import { useSlideIn } from './useSlideIn.ts';

interface SlideInProperties {
  readonly open: boolean;
  readonly title: ReactNode;
  readonly onClose: () => void;
  readonly onClosed?: () => void;
  readonly width?: number | string;
  readonly short?: boolean;
  readonly bodyStyle?: CSSProperties;
  readonly children: ReactNode;
}

export function SlideIn({ open, title, onClose, onClosed, width = 420, short = false, bodyStyle, children }: SlideInProperties) {
  const { settled, setSettled, isNarrow } = useSlideIn();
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
