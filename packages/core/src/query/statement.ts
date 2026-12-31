import { requirePresent, findValueIfKnown, isKeyOf, listKeys } from '#src/lookup.ts';
import { findAtCursor, completeQuery, highlightQuery, quoteValue, type QueryCompletion, type QueryRole } from './complete.ts';
import { isKeyword, toLowerCase, RULE_SET_FIELDS, tokenize, type QueryToken, type RuleSetField } from './language.ts';
import { parseOrError, ParseError, type QueryError } from './parse-error.ts';
import { parseQuery } from './parse.ts';
import { TokenReader } from './token-reader.ts';

export interface RuleStatement {
  set: Partial<Record<RuleSetField, string>>;
  where: string;
}

export type ParsedStatement = { ok: true; statement: RuleStatement } | { ok: false; error: QueryError };

class StatementParser {
  private readonly reader: TokenReader;

  public constructor(private readonly text: string) {
    this.reader = new TokenReader(text);
  }

  public readStatement(): { statement: RuleStatement } {
    const set = this.readSets();
    const where = requirePresent(this.reader.peek());
    if (set.category !== undefined && set.transfer !== undefined) {
      this.reader.fail('Set a category or a transfer, not both', this.reader.tokens[1]);
    }
    return { statement: { set, where: this.readWhere(where.end) } };
  }

  private readSets(): RuleStatement['set'] {
    if (!this.reader.isNext('set')) {
      this.reader.fail('Start with what the rule does, like set category = Groceries where payee ~~ tesco');
    }
    const set: RuleStatement['set'] = {};
    do {
      this.reader.skip();
      const field = this.readSetField(set);
      Object.assign(set, { [field]: this.readSetValue(field) });
    } while (this.reader.isNext('and'));
    if (!this.reader.isNext('where')) {
      this.reader.fail('Expected and, or where and the transactions it applies to');
    }
    return set;
  }

  private readSetField(set: RuleStatement['set']): RuleSetField {
    const field = this.reader.peek();
    const name = toLowerCase(field?.value ?? '');
    if (field?.kind !== 'word' || !isKeyOf(RULE_SET_FIELDS, name)) {
      this.reader.fail('Expected category, payee, memo or transfer to set', field);
    }
    if (findValueIfKnown(set, name) !== undefined) {
      this.reader.fail(`${name} is set twice`, field);
    }
    this.reader.skip();
    if (this.reader.peek()?.text !== '=') {
      this.reader.fail(`Expected = after ${name}`);
    }
    this.reader.skip();
    return name;
  }

  private readSetValue(name: RuleSetField): string {
    const value = this.reader.peek();
    if ((value?.kind !== 'word' && value?.kind !== 'string') || value.unterminated === true) {
      return this.reader.fail(`Expected a value for ${name}`, value);
    }
    this.reader.skip();
    return value.value;
  }

  private readWhere(offset: number): string {
    const where = this.text.slice(offset);
    const parsed = parseQuery(where);
    if (!parsed.ok) {
      const { message, start, end } = parsed.error;
      throw new ParseError({ message, start: start + offset, end: end + offset });
    }
    if (parsed.query === null) {
      this.reader.fail('Expected the transactions it applies to after where');
    }
    if (parsed.order) {
      const order = this.reader.tokens.find((token) => isKeyword(token, 'order') && token.start > offset);
      this.reader.fail('Only a search can use order by', order);
    }
    return where.trim();
  }
}

export const isSetStatement = (text: string): boolean => isKeyword(tokenize(text)[0], 'set');

export const parseRuleStatement = (text: string): ParsedStatement => parseOrError(() => new StatementParser(text).readStatement());

export function formatRuleStatement({ set, where }: RuleStatement): string {
  const parts = listKeys(RULE_SET_FIELDS).flatMap((field) => {
    const value = findValueIfKnown(set, field);
    return value === undefined ? [] : `${field} = ${quoteValue(value)}`;
  });
  return `set ${parts.join(' and ')} where ${where}`;
}

function findWhereIndex(tokens: readonly QueryToken[]): number {
  return tokens.findIndex((token, index) => isKeyword(token, 'where') && index > 0 && tokens[index - 1]?.kind !== 'operator');
}

function setRole(token: QueryToken, previous: QueryToken | undefined): QueryRole {
  if (isKeyword(token, 'set') || isKeyword(token, 'and') || isKeyword(token, 'where')) {
    return 'keyword';
  }
  if (token.kind === 'operator') {
    return token.text === '=' ? 'operator' : 'error';
  }
  if (previous?.kind === 'operator') {
    return token.unterminated === true ? 'error' : 'value';
  }
  return Object.hasOwn(RULE_SET_FIELDS, toLowerCase(token.value)) ? 'field' : 'error';
}

export function highlightStatement(text: string): { start: number; end: number; role: QueryRole }[] {
  const tokens = tokenize(text);
  const where = findWhereIndex(tokens);
  const parsed = parseRuleStatement(text);

  const isError = ({ start }: QueryToken) => !parsed.ok && parsed.error.start === start && start < text.length;
  const parts = (where === -1 ? tokens : tokens.slice(0, where + 1)).map((token, index) => ({
    start: token.start,
    end: token.end,
    role: isError(token) ? ('error' as const) : setRole(token, tokens[index - 1]),
  }));
  if (where === -1) {
    return parts;
  }
  const offset = requirePresent(tokens.at(where)).end;
  return [...parts, ...highlightQuery(text.slice(offset), offset)];
}

export function completeStatement(text: string, cursor: number): QueryCompletion {
  const tokens = tokenize(text);
  const where = findWhereIndex(tokens);
  const offset = where === -1 ? Infinity : requirePresent(tokens.at(where)).end;
  if (cursor > offset) {
    const completion = completeQuery(text.slice(offset), cursor - offset);
    return { ...completion, from: completion.from + offset, to: completion.to + offset };
  }
  const { before, prefix, from, to } = findAtCursor(tokens, cursor);
  const expect = findExpectedAfter(before.length);

  const field = toLowerCase(before.slice(-FIELD_AND_EQUALS)[0]?.value ?? '');
  return { expect, ...(expect === 'assigned' && isKeyOf(RULE_SET_FIELDS, field) && { field }), prefix, from, to, open: 0 };
}

const FIELD_AND_EQUALS = 2;

const SET_CYCLE = ['assign', 'equals', 'assigned', 'assign-next'] as const;

const findExpectedAfter = (tokens: number): QueryCompletion['expect'] =>
  tokens === 0 ? 'set' : requirePresent(SET_CYCLE[(tokens - 1) % SET_CYCLE.length]);
