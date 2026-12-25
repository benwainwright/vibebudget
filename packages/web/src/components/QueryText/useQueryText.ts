import { useQueryColours } from './useQueryColours.ts';
import { theme } from 'antd';

export function useQueryText() {
  const colours = useQueryColours();
  const { token } = theme.useToken();
  return { colours, token };
}
