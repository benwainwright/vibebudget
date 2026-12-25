import { atCursor, completeQuery, highlightQuery, quoteValue, type QueryCompletion, type QueryRole } from './complete.ts';
import { isKeyword, lower, RULE_SET_FIELDS, tokenize, type QueryToken, type RuleSetField } from './language.ts';
import { parsedOrError, ParseError, type QueryError } from './parse-error.ts';
import { parseQuery } from './parse.ts';
import { TokenReader } from './token-reader.ts';

/** A rule as written: what it sets, and the query for what it applies to. */
export interface RuleStatement {
  set: Partial<Record<RuleSetField, string>>;
  /** The query after `where`, as written. */
  where: string;
}

export type ParsedStatement = { ok: true; statement: RuleStatement } | { ok: false; error: QueryError };

/** Reads a rule: what it sets, then the query for what it applies to. */
class StatementParser {
  private readonly reader: TokenReader;

  constructor(private readonly text: string) {
    this.reader = new TokenReader(text);
  }

  readStatement(): { statement: RuleStatement } {
    const set = this.readSets();
    const where = this.reader.peek() as QueryToken;
    if (set.category !== undefined && set.transfer !== undefined)
      this.reader.fail('Set a category or a transfer, not both', this.reader.tokens[1]);
    return { statement: { set, where: this.readWhere(where.end) } };
  }

  /** Reads what the rule does, up to `where`. */
  private readSets(): RuleStatement['set'] {
    if (!this.reader.isNext('set')) this.reader.fail('Start with what the rule does, like set category = Groceries where payee ~ tesco');
    const set: RuleStatement['set'] = {};
    do {
      this.reader.skip();
      this.readSet(set);
    } while (this.reader.isNext('and'));
    if (!this.reader.isNext('where')) this.reader.fail('Expected and, or where and the transactions it applies to');
    return set;
  }

  /** Reads one thing the rule sets, such as `payee = Tesco`, and adds it to the rest. */
  private readSet(set: RuleStatement['set']): void {
    const field = this.reader.peek();
    const name = lower(field?.value ?? '') as RuleSetField;
    if (field?.kind !== 'word' || !Object.hasOwn(RULE_SET_FIELDS, name))
      this.reader.fail('Expected category, payee, memo or transfer to set', field);
    if (set[name] !== undefined) this.reader.fail(`${name} is set twice`, field);
    this.reader.skip();
    if (this.reader.peek()?.text !== '=') this.reader.fail(`Expected = after ${name}`);
    this.reader.skip();
    const value = this.reader.peek();
    if ((value?.kind !== 'word' && value?.kind !== 'string') || value.unterminated)
      return this.reader.fail(`Expected a value for ${name}`, value);
    this.reader.skip();
    set[name] = value.value;
  }

  /** Reads the query after `where`, which has to match something and can't order it. */
  private readWhere(offset: number): string {
    const where = this.text.slice(offset);
    const parsed = parseQuery(where);
    if (!parsed.ok) throw new ParseError(parsed.error.message, parsed.error.start + offset, parsed.error.end + offset);
    if (parsed.query === null) this.reader.fail('Expected the transactions it applies to after where');
    if (parsed.order) {
      const order = this.reader.tokens.find((token) => isKeyword(token, 'order') && token.start > offset);
      this.reader.fail('A rule can’t order what it matches', order);
    }
    return where.trim();
  }
}

/** Reads a rule: `set category = Groceries and payee = Tesco where payee ~ tesco`. */
export const parseRuleStatement = (text: string): ParsedStatement => parsedOrError(() => new StatementParser(text).readStatement());

/** A rule written out from what it sets and where. */
export function formatRuleStatement({ set, where }: RuleStatement): string {
  const parts = (Object.keys(RULE_SET_FIELDS) as RuleSetField[]).flatMap((field) =>
    set[field] === undefined ? [] : [`${field} = ${quoteValue(set[field])}`],
  );
  return `set ${parts.join(' and ')} where ${where}`;
}

/** Where `where` is in a rule, once what it sets has been read, or -1. */
function whereIndex(tokens: readonly QueryToken[]): number {
  return tokens.findIndex((token, index) => isKeyword(token, 'where') && index > 0 && tokens[index - 1]?.kind !== 'operator');
}

/** What a token of what a rule sets reads as, given the one before it. */
function setRole(token: QueryToken, previous: QueryToken | undefined): QueryRole {
  if (isKeyword(token, 'set') || isKeyword(token, 'and') || isKeyword(token, 'where')) return 'keyword';
  if (token.kind === 'operator') return token.text === '=' ? 'operator' : 'error';
  if (previous?.kind === 'operator') return token.unterminated ? 'error' : 'value';
  return Object.hasOwn(RULE_SET_FIELDS, lower(token.value)) ? 'field' : 'error';
}

/** Colours a rule: what it sets, then its query. */
export function highlightStatement(text: string): { start: number; end: number; role: QueryRole }[] {
  const tokens = tokenize(text);
  const where = whereIndex(tokens);
  const parsed = parseRuleStatement(text);
  // The token the error points at, unless it's past the end.
  const isError = ({ start }: QueryToken) => !parsed.ok && parsed.error.start === start && start < text.length;
  const parts = (where === -1 ? tokens : tokens.slice(0, where + 1)).map((token, index) => ({
    start: token.start,
    end: token.end,
    role: isError(token) ? ('error' as const) : setRole(token, tokens[index - 1]),
  }));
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
  const expect = expectedAfter(before.length);
  // The field its value is for is two back, before the `=`.
  const field = lower(before.slice(-FIELD_AND_EQUALS)[0]?.value ?? '') as RuleSetField;
  return { expect, ...(expect === 'assigned' ? { field } : {}), prefix, from, to, open: 0 };
}

/** The tokens before a value: its field, and `=`. */
const FIELD_AND_EQUALS = 2;

/** What comes after `set`, over and over: a field, `=`, its value, then `and` or `where`. */
const SET_CYCLE = ['assign', 'equals', 'assigned', 'assign-next'] as const;

const expectedAfter = (tokens: number): QueryCompletion['expect'] =>
  tokens === 0 ? 'set' : (SET_CYCLE[(tokens - 1) % SET_CYCLE.length] as (typeof SET_CYCLE)[number]);
