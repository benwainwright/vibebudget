import type { theme } from 'antd';

type Token = ReturnType<typeof theme.useToken>['token'];

export const buildPopupStyle = (token: Token) => ({
  padding: 4,
  background: token.colorBgElevated,
  borderRadius: token.borderRadiusLG,
  boxShadow: token.boxShadowSecondary,
});
