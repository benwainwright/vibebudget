import type { ReactNode } from 'react';
import { ConfigProvider, theme } from 'antd';

const FAINT_TEXT = 'rgba(255, 255, 255, 0.65)';

const ON_DARK = {
  algorithm: theme.darkAlgorithm,
  token: {
    colorPrimaryBorder: '#fff',
    colorSuccessText: '#6abe39',
    colorErrorText: '#ff7875',
    colorWarningText: '#faad14',
    colorTextDescription: FAINT_TEXT,
    colorTextTertiary: FAINT_TEXT,
  },
};

interface OnDarkProperties {
  readonly children: ReactNode;
}

export function OnDark({ children }: OnDarkProperties) {
  return <ConfigProvider theme={ON_DARK}>{children}</ConfigProvider>;
}
