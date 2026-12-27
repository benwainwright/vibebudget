import { type ReactNode, type CSSProperties } from 'react';
import { Drawer, Typography } from 'antd';
import { Announcer } from '#src/components/core/Announcer/Announcer.tsx';
import { KeptWhileClosing } from './KeptWhileClosing.tsx';
import { drawerPlace } from './drawer-place.ts';
import { Settled } from './useSettled.ts';
import { useSlideIn } from './useSlideIn.ts';

export interface PanelProperties {
  readonly open: boolean;
  readonly title: ReactNode;
  readonly onClose: () => void;
  readonly onClosed?: () => void;
  readonly isWide?: boolean;
  readonly width?: string;
  readonly short?: boolean;
  readonly bodyStyle?: CSSProperties;
  readonly extra?: ReactNode;
  readonly children: ReactNode;
}

const ROOM_FOR_BUTTONS = { paddingBottom: 'var(--panel-end)', scrollPaddingBottom: '7rem' };

export function Panel({ open, title, onClose, onClosed, bodyStyle = ROOM_FOR_BUTTONS, extra, children, ...size }: PanelProperties) {
  const { settled, onOpenChanged, isNarrow } = useSlideIn(onClosed);
  return (
    <Drawer
      open={open}
      onClose={onClose}
      afterOpenChange={onOpenChanged}
      {...drawerPlace({ ...size, isNarrow })}
      title={
        <Typography.Title level={2} style={{ margin: 0, fontSize: '1rem' }}>
          <KeptWhileClosing open={open}>{title}</KeptWhileClosing>
        </Typography.Title>
      }
      extra={extra}
      push={false}
      destroyOnHidden
      styles={{ body: bodyStyle, ...(!open && { section: { pointerEvents: 'none' } }) }}
    >
      <Settled.Provider value={settled}>
        <KeptWhileClosing open={open}>{children}</KeptWhileClosing>
        <Announcer />
      </Settled.Provider>
    </Drawer>
  );
}
