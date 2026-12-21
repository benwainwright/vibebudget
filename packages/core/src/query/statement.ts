import { atCursor, completeQuery, highlightQuery, quoteValue, type QueryCompletion, type QueryRole } from './complete.ts';
import { isKeyword, lower, RULE_SET_FIELDS, tokenize, type QueryToken, type RuleSetField } from './language.ts';
import { ParseError, parseQuery, type QueryError } from './parse.ts';

/** A rule as written: what it sets, and the query for what it applies to. */
export interface RuleStatement {
  set: Partial<Record<RuleSetField, string>>;
  /** The query after `where`, as written. */
  where: string;
}

export type ParsedStatement = { ok: true; statement: RuleStatement } | { ok: false; error: QueryError };

/** Reads a rule: `set category = Groceries and payee = Tesco where payee ~ tesco`. */
export function parseRuleStatement(text: string): ParsedStatement {
  const tokens = tokenize(text);
  let at = 0;
  const peek = () => tokens[at];
  const fail = (message: string, token = peek()): never => {
    throw new ParseError(message, token?.start ?? text.length, token?.end ?? text.length);
  };
  try {
    if (!isKeyword(peek(), 'set')) fail('Start with what the rule does, like set category = Groceries where payee ~ tesco');
    at++;
    const set: RuleStatement['set'] = {};
    for (;;) {
      const field = peek();
      const name = lower(field?.value ?? '') as RuleSetField;
      if (field?.kind !== 'word' || !Object.hasOwn(RULE_SET_FIELDS, name)) fail('Expected category, payee, memo or transfer to set', field);
      if (set[name] !== undefined) fail(`${name} is set twice`, field);
      at++;
      if (peek()?.text !== '=') fail(`Expected = after ${name}`);
      at++;
      const value = peek();
      if ((value?.kind !== 'word' && value?.kind !== 'string') || value.unterminated) fail(`Expected a value for ${name}`, value);
      at++;
      set[name] = (value as QueryToken).value;
      if (isKeyword(peek(), 'and')) at++;
      else if (isKeyword(peek(), 'where')) break;
      else fail('Expected and, or where and the transactions it applies to');
    }
    const where = peek() as QueryToken;
    if (set.category !== undefined && set.transfer !== undefined) fail('Set a category or a transfer, not both', tokens[1]);
    const offset = where.end;
    const query = text.slice(offset);
    const parsed = parseQuery(query);
    if (!parsed.ok) throw new ParseError(parsed.error.message, parsed.error.start + offset, parsed.error.end + offset);
    if (parsed.query === null) fail('Expected the transactions it applies to after where', undefined);
    if (parsed.order)
      fail(
        'A rule can’t order what it matches',
        tokens.find((token) => isKeyword(token, 'order') && token.start > offset),
      );
    return { ok: true, statement: { set, where: query.trim() } };
  } catch (error) {
    const { message, start, end } = error as ParseError;
    return { ok: false, error: { message, start, end } };
  }
}

/** A rule written out from what it sets and where. */
export function formatRuleStatement({ set, where }: RuleStatement): string {
  const parts = (Object.keys(RULE_SET_FIELDS) as RuleSetField[]).flatMap((field) =>
    set[field] === undefined ? [] : [`${field} = ${quoteValue(set[field] as string)}`],
  );
  return `set ${parts.join(' and ')} where ${where}`;
}

/** Where `where` is in a rule, once what it sets has been read, or -1. */
function whereIndex(tokens: readonly QueryToken[]): number {
  return tokens.findIndex((token, index) => isKeyword(token, 'where') && index > 0 && tokens[index - 1]?.kind !== 'operator');
}

/** Colours a rule: what it sets, then its query. */
export function highlightStatement(text: string): { start: number; end: number; role: QueryRole }[] {
  const tokens = tokenize(text);
  const where = whereIndex(tokens);
  const head = where === -1 ? tokens : tokens.slice(0, where + 1);
  const parsed = parseRuleStatement(text);
  const parts = head.map((token, index) => {
    const previous = head[index - 1];
    let role: QueryRole;
    if (isKeyword(token, 'set') || isKeyword(token, 'and') || isKeyword(token, 'where')) role = 'keyword';
    else if (token.kind === 'operator') role = token.text === '=' ? 'operator' : 'error';
    else if (previous?.kind === 'operator') role = token.unterminated ? 'error' : 'value';
    else if (Object.hasOwn(RULE_SET_FIELDS, lower(token.value))) role = 'field';
    else role = 'error';
    // The token the error points at, unless it's past the end.
    if (!parsed.ok && parsed.error.start === token.start && parsed.error.start < text.length) role = 'error';
    return { start: token.start, end: token.end, role };
  });
  if (where === -1) return parts;
  const offset = (tokens[where] as QueryToken).end;
  return [...parts, ...highlightQuery(text.slice(offset), offset)];
}

/** What can go at the cursor in a rule: what it sets, then the query. */
export function completeStatement(text: string, cursor: number): QueryCompletion {
  const tokens = tokenize(text);
  const where = whereIndex(tokens);
  const offset = where === -1 ? Infinity : (tokens[where] as QueryToken).end;
  if (cursor > offset) {
    const completion = completeQuery(text.slice(offset), cursor - offset);
    return { ...completion, from: completion.from + offset, to: completion.to + offset };
  }
  const { before, prefix, from, to } = atCursor(tokens, cursor);
  let expect: QueryCompletion['expect'] = 'set';
  let field: RuleSetField | undefined;
  for (const token of before) {
    if (expect === 'set') expect = 'assign';
    else if (expect === 'assign') {
      field = lower(token.value) as RuleSetField;
      expect = 'equals';
    } else if (expect === 'equals') expect = 'assigned';
    else if (expect === 'assigned') expect = 'assign-next';
    else expect = 'assign';
  }
  return { expect, ...(expect === 'assigned' ? { field } : {}), prefix, from, to, open: 0 };
}
