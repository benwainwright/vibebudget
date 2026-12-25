import { theme } from 'antd';

export function useSideLink() {
  const { token } = theme.useToken();
  return { token };
}
