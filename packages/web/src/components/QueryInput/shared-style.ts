import type { theme } from 'antd';

type Token = ReturnType<typeof theme.useToken>['token'];

export const textStyle = (token: Token) => ({
  font: 'inherit',
  fontSize: token.fontSize,
  letterSpacing: 'normal',
  padding: '4px 11px 4px 32px',
  whiteSpace: 'pre' as const,
  lineHeight: '22px',
});

export const popupStyle = (token: Token) => ({
  padding: 4,
  background: token.colorBgElevated,
  borderRadius: token.borderRadiusLG,
  boxShadow: token.boxShadowSecondary,
});
