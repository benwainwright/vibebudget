import { Typography } from 'antd';
import type { ReactNode } from 'react';

interface SubtitleProperties {
  readonly isUnderPage?: boolean;
  readonly children: ReactNode;
}

const IN_A_PANEL = 3;

export function Subtitle({ isUnderPage = false, children }: SubtitleProperties) {
  return (
    <Typography.Title
      level={isUnderPage ? 2 : IN_A_PANEL}
      style={{ margin: 0, fontSize: 'inherit', lineHeight: 'inherit' }}
    >
      {children}
    </Typography.Title>
  );
}
