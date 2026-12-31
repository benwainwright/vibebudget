import { completeQuery, completeStatement, isSetStatement, type QueryCompletion } from '@budget/core';
import { GRAMMARS } from '#src/components/domain/rules/QueryText/grammars.ts';

interface GrammarInput {
  readonly text: string;
  readonly rule: boolean;
  readonly canSet: boolean;
}

function completeEither(text: string, cursor: number): QueryCompletion {
  const isPastSet = isSetStatement(text) && cursor > text.trimEnd().length - text.trim().length + 'set'.length;
  if (isPastSet) {
    return completeStatement(text, cursor);
  }
  const completion = completeQuery(text, cursor);
  const isFirst = completion.expect === 'term' && text.slice(0, completion.from).trim() === '';
  return isFirst ? { ...completion, expect: 'start' } : completion;
}

export function buildGrammarFor({ text, rule, canSet }: GrammarInput) {
  const isSetting = rule || (canSet && isSetStatement(text));
  const grammar = GRAMMARS[isSetting ? 'rule' : 'search'];
  return { isSetting, parse: grammar.parse, complete: canSet ? completeEither : grammar.complete };
}
