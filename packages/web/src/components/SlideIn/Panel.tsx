import { type ReactNode, type CSSProperties } from 'react';
import { Drawer, Typography } from 'antd';
import { KeptWhileClosing } from './KeptWhileClosing.tsx';
import { definedOnly } from '@budget/core';
import { Settled } from './useSettled.ts';
import { useSlideIn } from './useSlideIn.ts';

const DEFAULT_WIDTH = 420;

export interface PanelProperties {
  readonly open: boolean;
  readonly title: ReactNode;
  readonly onClose: () => void;
  readonly onClosed?: () => void;
  readonly width?: number | string;
  readonly short?: boolean;
  readonly bodyStyle?: CSSProperties;
  readonly children: ReactNode;
}

export function Panel({ open, title, onClose, onClosed, width = DEFAULT_WIDTH, short = false, bodyStyle, children }: PanelProperties) {
  const { settled, setSettled, isNarrow } = useSlideIn();
  const narrowSize = short ? 'auto' : '85%';
  return (
    <Drawer
      open={open}
      onClose={onClose}
      afterOpenChange={(opened) => {
        setSettled(opened);
        if (!opened) {
          onClosed?.();
        }
      }}
      placement={isNarrow ? 'bottom' : 'right'}
      size={isNarrow ? narrowSize : width}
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
