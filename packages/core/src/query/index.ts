/**
 * A small query language for finding transactions, such as
 *
 *     payee ~ londis and (amount > 10 or not category in [Groceries, "Eating out"]) order by date desc
 *
 * A clause is a field, an operator and a value, or a field, `in` and a list
 * of values in square brackets. Clauses join with `and` and `or`, `and`
 * binding tighter, with `and` taken as read between two clauses side by
 * side. `not` turns one around, and brackets group them. A word on its own
 * looks for that text in the payee or memo. Values with spaces go in double
 * quotes. `order by` a field, `asc` or `desc`, can end it.
 *
 * Rules use a statement around a query: `set category = Groceries and
 * payee = Tesco where payee ~ "tesco stores"`.
 */

export {
  operatorsFor,
  ORDER_FIELDS,
  QUERY_FIELDS,
  QUERY_KEYWORDS,
  QUERY_OPERATORS,
  RULE_SET_FIELDS,
  tokenize,
  type QueryField,
  type QueryFieldKind,
  type QueryOperator,
  type QueryOrder,
  type QueryToken,
  type RuleSetField,
} from './language.ts';
export { parseQuery, withOrder, type ParsedQuery, type QueryError, type QueryNode, type QueryValue } from './parse.ts';
export { matchesQuery, matchesQueryText, NO_NAMES, type QueryNames, type Searchable } from './match.ts';
export { completeQuery, highlightQuery, quoteValue, type QueryCompletion, type QueryRole } from './complete.ts';
export {
  completeStatement,
  formatRuleStatement,
  highlightStatement,
  parseRuleStatement,
  type ParsedStatement,
  type RuleStatement,
} from './statement.ts';
export { amountClauses, similarPayments } from './build.ts';
export { boundedQuery, dateBounds, type DateBounds } from './bounds.ts';
export { dateRange, isRelative, RELATIVE_DATES } from './relative.ts';
