import type { QueryRole } from '@budget/core';
import { GRAMMARS } from './grammars.ts';

export function pieces(text: string, isRule = false): { text: string; role: QueryRole }[] {
  const parts: { text: string; role: QueryRole }[] = [];
  let at = 0;
  for (const part of GRAMMARS[isRule ? 'rule' : 'search'].highlight(text)) {
    if (part.start > at) parts.push({ text: text.slice(at, part.start), role: 'text' });
    parts.push({ text: text.slice(part.start, part.end), role: part.role });
    at = part.end;
  }
  return parts;
}
