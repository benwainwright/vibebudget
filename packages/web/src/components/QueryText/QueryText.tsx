import {
  parseQuery,
  highlightQuery,
  completeQuery,
  parseRuleStatement,
  highlightStatement,
  completeStatement,
  type QueryRole,
} from '@budget/core';
import { theme } from 'antd';

export const GRAMMARS = {
  search: { parse: parseQuery, highlight: highlightQuery, complete: completeQuery },
  rule: { parse: parseRuleStatement, highlight: highlightStatement, complete: completeStatement },
};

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

export function pieces(text: string, isRule = false): { text: string; role: QueryRole }[] {
  const parts: { text: string; role: QueryRole }[] = [];
  let at = 0;
  for (const part of (isRule ? highlightStatement : highlightQuery)(text)) {
    if (part.start > at) parts.push({ text: text.slice(at, part.start), role: 'text' });
    parts.push({ text: text.slice(part.start, part.end), role: part.role });
    at = part.end;
  }
  return parts;
}

export function QueryText({ query, rule = false }: { query: string; rule?: boolean }) {
  const colours = useQueryColours();
  const { token } = theme.useToken();
  return (
    <code style={{ fontFamily: token.fontFamilyCode, fontSize: 12, whiteSpace: 'pre-wrap', background: 'none' }}>
      {pieces(query, rule).map((piece, index) => (
        <span key={index} data-role={piece.role} style={{ color: colours[piece.role] }}>
          {piece.text}
        </span>
      ))}
    </code>
  );
}
