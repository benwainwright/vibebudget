import { Divider, Typography } from 'antd';
import type { ReactNode } from 'react';
import styles from './Layout.module.css';

interface NavHeadingProperties {
  readonly children: string;
  readonly beside?: ReactNode;
}

export function NavHeading({ children, beside }: NavHeadingProperties) {
  return (
    <div className={styles['navHeading']}>
      <Divider aria-hidden className={String(styles['navRuleBefore'])} />
      <h2>
        <Typography.Text>{children}</Typography.Text>
      </h2>
      {beside}
      <Divider aria-hidden className={String(styles['navRule'])} />
    </div>
  );
}
