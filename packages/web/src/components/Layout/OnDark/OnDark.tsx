import type { ReactNode } from 'react';
import { ConfigProvider, theme } from 'antd';

export function OnDark({ children }: { children: ReactNode }) {
  return <ConfigProvider theme={{ algorithm: theme.darkAlgorithm }}>{children}</ConfigProvider>;
}
