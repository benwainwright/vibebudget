import type { ReactNode } from 'react';
import { ConfigProvider, theme } from 'antd';

interface OnDarkProperties {
  readonly children: ReactNode;
}

export function OnDark({ children }: OnDarkProperties) {
  return <ConfigProvider theme={{ algorithm: theme.darkAlgorithm }}>{children}</ConfigProvider>;
}
