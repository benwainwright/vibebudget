import {
  canBeEmpty,
  EMPTY_TESTS,
  listOperatorsFor,
  ORDER_FIELDS,
  QUERY_FIELDS,
  QUERY_OPERATORS,
  RULE_SET_FIELDS,
  getValue,
  findValueIfKnown,
  type QueryCompletion,
  type QueryField,
  isKeyOf,
  listKeys,
  requireNarrowed,
} from '@budget/core';
import { suggestValues } from './suggest-values.ts';
import { MAX_SUGGESTIONS, type QuerySuggestion, type ValueField, type ValuesFor } from './types.ts';

const FIELDS = listKeys(QUERY_FIELDS);
const SET_FIELDS = listKeys(RULE_SET_FIELDS);

const FIELD_SUGGESTIONS: QuerySuggestion[] = FIELDS.map((field) => ({
  kind: 'field',
  label: field,
  insert: field,
  detail: getValue(QUERY_FIELDS, field).description,
}));

export const isDateField = (field: ValueField | undefined) => field !== undefined && findValueIfKnown(QUERY_FIELDS, field)?.kind === 'date';

const buildKeyword = ({ label, detail }: { label: string; detail: string }): QuerySuggestion => ({
  kind: 'keyword',
  label,
  insert: label,
  detail,
});

const isQueryField = (field: QueryCompletion['field']): field is QueryField => field !== undefined && isKeyOf(QUERY_FIELDS, field);

const buildOperatorSuggestion = ({
  label,
  insert = label,
  detail,
}: {
  label: string;
  insert?: string;
  detail: string;
}): QuerySuggestion => ({
  kind: 'operator',
  label,
  insert,
  detail,
});

const suggestOperators = (field: QueryField): QuerySuggestion[] => [
  ...listOperatorsFor(field).map((operator) =>
    buildOperatorSuggestion({
      label: operator,
      insert: operator === 'in' ? 'in [' : operator,
      detail: getValue(QUERY_OPERATORS, operator),
    }),
  ),
  ...(canBeEmpty(field)
    ? listKeys(EMPTY_TESTS).map((label) => buildOperatorSuggestion({ label, detail: getValue(EMPTY_TESTS, label) }))
    : []),
];

const EMPTY = buildOperatorSuggestion({ label: 'empty', detail: EMPTY_TESTS['is empty'] });
const NOT_EMPTY = buildOperatorSuggestion({ label: 'not empty', detail: EMPTY_TESTS['is not empty'] });

const suggestNext = (openBrackets: number): QuerySuggestion[] => [
  buildKeyword({ label: 'and', detail: 'Both must match' }),
  buildKeyword({ label: 'or', detail: 'Either can match' }),
  ...(openBrackets > 0 ? [buildKeyword({ label: ')', detail: 'Closes the group' })] : []),
  buildKeyword({ label: 'order by', detail: 'Sorts what matches' }),
  ...FIELD_SUGGESTIONS,
];

const SUGGESTIONS: Record<Exclude<QueryCompletion['expect'], 'value' | 'assigned'>, (completion: QueryCompletion) => QuerySuggestion[]> = {
  start: () => [
    ...FIELD_SUGGESTIONS,
    buildKeyword({ label: 'set', detail: 'Changes everything that matches' }),
    buildKeyword({ label: 'not', detail: 'Turns what follows around' }),
    buildKeyword({ label: '(', detail: 'Groups clauses' }),
  ],
  term: () => [
    ...FIELD_SUGGESTIONS,
    buildKeyword({ label: 'not', detail: 'Turns what follows around' }),
    buildKeyword({ label: '(', detail: 'Groups clauses' }),
  ],
  operator: ({ field }) => suggestOperators(requireNarrowed(field, isQueryField)),
  is: ({ field }) => (canBeEmpty(requireNarrowed(field, isQueryField)) ? [EMPTY, NOT_EMPTY] : []),
  'is-not': () => [buildOperatorSuggestion({ label: 'empty', detail: EMPTY_TESTS['is not empty'] })],
  list: () => [buildKeyword({ label: '[', detail: 'Starts the list' })],
  'list-next': () => [buildKeyword({ label: ',', detail: 'Another value' }), buildKeyword({ label: ']', detail: 'Ends the list' })],
  next: ({ open }) => suggestNext(open),
  by: () => [buildKeyword({ label: 'by', detail: 'Then the field to order by' })],
  'order-field': () => ORDER_FIELDS.map((name) => ({ kind: 'field', label: name, insert: name })),
  direction: () => [
    buildKeyword({ label: 'asc', detail: 'Smallest, earliest or A first' }),
    buildKeyword({ label: 'desc', detail: 'Largest, latest or Z first' }),
  ],
  set: () => [buildKeyword({ label: 'set', detail: 'What the rule does to what matches' })],
  assign: () => SET_FIELDS.map((name) => ({ kind: 'field', label: name, insert: name, detail: getValue(RULE_SET_FIELDS, name) })),
  equals: () => [{ kind: 'operator', label: '=', insert: '=', detail: 'Sets it to' }],
  'assign-next': () => [
    buildKeyword({ label: 'and', detail: 'Sets something else too' }),
    buildKeyword({ label: 'where', detail: 'Then which transactions it applies to' }),
  ],
  end: () => [],
};

export function suggest(completion: QueryCompletion, listValues: ValuesFor): QuerySuggestion[] {
  const { expect, prefix } = completion;
  if (expect === 'value' || expect === 'assigned') {
    return suggestValues(completion, listValues);
  }
  const typed = prefix.toLowerCase();
  const matching = getValue(SUGGESTIONS, expect)(completion).filter((item) => item.label.startsWith(typed) && item.label !== typed);
  return expect === 'operator' ? matching : matching.slice(0, MAX_SUGGESTIONS);
}
