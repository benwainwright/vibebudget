import {
  completeQuery,
  completeStatement,
  highlightQuery,
  highlightStatement,
  parseQuery,
  parseRuleStatement,
} from '@budget/core';

export const GRAMMARS = {
  search: { parse: parseQuery, highlight: highlightQuery, complete: completeQuery },
  rule: { parse: parseRuleStatement, highlight: highlightStatement, complete: completeStatement },
};
