import { Typography } from 'antd';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import styles from './PageHeader.module.css';
import { useTitleSlot } from './useTitleSlot.ts';

interface PageTitleProperties {
  readonly children: ReactNode;
  readonly beside: ReactNode;
}

export function PageTitle({ children, beside }: PageTitleProperties) {
  const slot = useTitleSlot();
  const heading = (
    <>
      <Typography.Title level={1} tabIndex={-1} style={{ margin: 0 }}>
        {children}
      </Typography.Title>
      {beside}
    </>
  );
  return slot ? createPortal(heading, slot) : <div className={styles['title']}>{heading}</div>;
}
