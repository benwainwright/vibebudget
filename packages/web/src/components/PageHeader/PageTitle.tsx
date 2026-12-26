import { Typography } from 'antd';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTitleSlot } from './useTitleSlot.ts';

interface PageTitleProperties {
  readonly children: ReactNode;
}

export function PageTitle({ children }: PageTitleProperties) {
  const slot = useTitleSlot();
  const heading = (
    <Typography.Title level={2} style={{ margin: 0 }}>
      {children}
    </Typography.Title>
  );
  return slot ? createPortal(heading, slot) : heading;
}
