import {
  operatorsFor,
  ORDER_FIELDS,
  QUERY_FIELDS,
  QUERY_OPERATORS,
  RULE_SET_FIELDS,
  valueFor,
  valueIfKnown,
  type QueryCompletion,
  type QueryField,
  isKeyOf,
  keysOf,
  narrowed,
} from '@budget/core';
import { suggestValues } from './suggest-values.ts';
import { MAX_SUGGESTIONS, type QuerySuggestion, type ValueField, type ValuesFor } from './types.ts';

const FIELDS = keysOf(QUERY_FIELDS);
const SET_FIELDS = keysOf(RULE_SET_FIELDS);

const FIELD_SUGGESTIONS: QuerySuggestion[] = FIELDS.map((field) => ({
  kind: 'field',
  label: field,
  insert: `${field} `,
  detail: valueFor(QUERY_FIELDS, field).description,
}));

export const isDateField = (field: ValueField | undefined) => field !== undefined && valueIfKnown(QUERY_FIELDS, field)?.kind === 'date';

const keyword = ({ label, detail, insert = `${label} ` }: { label: string; detail: string; insert?: string }): QuerySuggestion => ({
  kind: 'keyword',
  label,
  insert,
  detail,
});

const isQueryField = (field: QueryCompletion['field']): field is QueryField => field !== undefined && isKeyOf(QUERY_FIELDS, field);

const suggestOperators = (field: QueryField): QuerySuggestion[] =>
  operatorsFor(field).map((operator) => ({
    kind: 'operator',
    label: operator,
    insert: operator === 'in' ? 'in [' : `${operator} `,
    detail: valueFor(QUERY_OPERATORS, operator),
  }));

const suggestNext = (openBrackets: number): QuerySuggestion[] => [
  keyword({ label: 'and', detail: 'Both must match' }),
  keyword({ label: 'or', detail: 'Either can match' }),
  ...(openBrackets > 0 ? [keyword({ label: ')', detail: 'Closes the group', insert: ') ' })] : []),
  keyword({ label: 'order by', detail: 'Sorts what matches', insert: 'order by ' }),
  ...FIELD_SUGGESTIONS,
];

const SUGGESTIONS: Record<Exclude<QueryCompletion['expect'], 'value' | 'assigned'>, (completion: QueryCompletion) => QuerySuggestion[]> = {
  term: () => [
    ...FIELD_SUGGESTIONS,
    keyword({ label: 'not', detail: 'Turns what follows around' }),
    keyword({ label: '(', detail: 'Groups clauses', insert: '(' }),
  ],
  operator: ({ field }) => suggestOperators(narrowed(field, isQueryField)),
  list: () => [keyword({ label: '[', detail: 'Starts the list', insert: '[' })],
  'list-next': () => [
    keyword({ label: ',', detail: 'Another value', insert: ', ' }),
    keyword({ label: ']', detail: 'Ends the list', insert: '] ' }),
  ],
  next: ({ open }) => suggestNext(open),
  by: () => [keyword({ label: 'by', detail: 'Then the field to order by' })],
  'order-field': () => ORDER_FIELDS.map((name) => ({ kind: 'field', label: name, insert: `${name} ` })),
  direction: () => [
    keyword({ label: 'asc', detail: 'Smallest, earliest or A first' }),
    keyword({ label: 'desc', detail: 'Largest, latest or Z first' }),
  ],
  set: () => [keyword({ label: 'set', detail: 'What the rule does to what matches' })],
  assign: () => SET_FIELDS.map((name) => ({ kind: 'field', label: name, insert: `${name} `, detail: valueFor(RULE_SET_FIELDS, name) })),
  equals: () => [{ kind: 'operator', label: '=', insert: '= ', detail: 'Sets it to' }],
  'assign-next': () => [
    keyword({ label: 'and', detail: 'Sets something else too' }),
    keyword({ label: 'where', detail: 'Then which transactions it applies to' }),
  ],
  end: () => [],
};

export function suggest(completion: QueryCompletion, valuesFor: ValuesFor): QuerySuggestion[] {
  const { expect, prefix } = completion;
  if (expect === 'value' || expect === 'assigned') {
    return suggestValues(completion, valuesFor);
  }
  const typed = prefix.toLowerCase();
  return valueFor(
    SUGGESTIONS,
    expect,
  )(completion)
    .filter((item) => item.label.startsWith(typed) && item.label !== typed)
    .slice(0, MAX_SUGGESTIONS);
}
