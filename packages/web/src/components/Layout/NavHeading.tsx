import { Divider } from 'antd';
import type { ReactNode } from 'react';
import styles from './Layout.module.css';

interface NavHeadingProperties {
  readonly children: string;
  readonly beside?: ReactNode;
}

export function NavHeading({ children, beside }: NavHeadingProperties) {
  return (
    <Divider titlePlacement="start" plain style={{ margin: '12px 0 8px' }}>
      <h2 className={styles['navHeading']}>{children}</h2> {beside}
    </Divider>
  );
}
