import type { QueryRole } from '@budget/core';
import { theme } from 'antd';

export function useQueryColours(): Record<QueryRole, string> {
  const { token } = theme.useToken();
  return {
    keyword: token.purple6,
    field: token.colorPrimary,
    operator: token.orange6,
    value: token.green7,
    text: token.colorText,
    bracket: token.colorTextSecondary,
    error: token.colorError,
  };
}
