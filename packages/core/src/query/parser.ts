import { valueFor, isAnyOf, isKeyOf } from '#src/lookup.ts';
import { compareValue } from './compare-value.ts';
import {
  canBeEmpty,
  fieldOf,
  isKeyword,
  lower,
  operatorsFor,
  ORDER_FIELDS,
  QUERY_FIELDS,
  QUERY_OPERATORS,
  type QueryField,
  type QueryOperator,
  type QueryOrder,
  type QueryToken,
} from './language.ts';
import type { QueryNode, QueryValue } from './nodes.ts';
import { readRelative } from './relative.ts';
import { TokenReader } from './token-reader.ts';
import { relativeWordsFrom } from './walk.ts';

const ORDER_BY_TOKENS = 2;

const isSymbol = (text: string): text is Exclude<QueryOperator, 'in'> =>
  isKeyOf(QUERY_OPERATORS, text) && text !== 'in';

export class QueryParser {
  private readonly reader: TokenReader;

  public constructor(text: string) {
    this.reader = new TokenReader(text);
  }

  public readQuery(): { query: QueryNode | null; order?: QueryOrder } {
    const query = this.reader.tokens.length === 0 || this.isOrderNext() ? null : this.readOr();
    const order = this.isOrderNext() ? this.readOrder() : undefined;
    const extra = this.reader.peek();
    if (extra) {
      this.reader.fail(
        extra.kind === 'close' ? 'Didn’t expect ) without its (' : `Didn’t expect ${extra.text}`,
      );
    }
    return { query, ...(order && { order }) };
  }

  private isOrderNext(): boolean {
    return this.reader.isNext('order') && isKeyword(this.reader.remaining()[1], 'by');
  }

  private isTermNext(): boolean {
    const token = this.reader.peek();
    if (token === undefined || this.isOrderNext()) {
      return false;
    }
    const isWord = token.kind === 'word' && !isKeyword(token, 'or');
    return isWord || token.kind === 'open' || token.kind === 'string';
  }

  private readOr(): QueryNode {
    let node = this.readAnd();
    while (this.reader.isNext('or')) {
      this.reader.skip();
      node = { type: 'or', left: node, right: this.readAnd() };
    }
    return node;
  }

  private readAnd(): QueryNode {
    let node = this.readNot();
    while (this.reader.isNext('and') || this.isTermNext()) {
      if (this.reader.isNext('and')) {
        this.reader.skip();
      }
      node = { type: 'and', left: node, right: this.readNot() };
    }
    return node;
  }

  private readNot(): QueryNode {
    if (!this.reader.isNext('not')) {
      return this.readTerm();
    }
    this.reader.skip();
    return { type: 'not', node: this.readNot() };
  }

  private readTerm(): QueryNode {
    const next = this.reader.peek();
    if (next === undefined) {
      return this.reader.fail('Expected something to search for');
    }
    if (next.kind === 'open') {
      return this.readBrackets();
    }
    if (next.kind === 'string') {
      return this.readText(next);
    }
    if (next.kind === 'word' && !isKeyword(next, 'and') && !isKeyword(next, 'or')) {
      return this.readClause(next);
    }
    return this.reader.fail(
      next.kind === 'operator'
        ? `Expected a field before ${next.text}`
        : `Didn’t expect ${next.text}`,
    );
  }

  private readBrackets(): QueryNode {
    this.reader.skip();
    const node = this.readOr();
    if (this.reader.peek()?.kind !== 'close') {
      this.reader.fail('Expected )');
    }
    this.reader.skip();
    return node;
  }

  private readText(token: QueryToken): QueryNode {
    if (token.unterminated === true) {
      this.reader.fail('Expected a closing "', token);
    }
    this.reader.skip();
    return { type: 'text', value: token.value };
  }

  private readClause(token: QueryToken): QueryNode {
    this.reader.skip();
    const field = fieldOf(token);
    const operator = this.reader.peek();
    if (field !== null && isKeyword(operator, 'in')) {
      this.takeOperator({ field, operator: 'in', token: operator });
      return this.readList(field);
    }
    if (field !== null && isKeyword(operator, 'is')) {
      return this.readEmptyTest(field);
    }
    if (field === null || operator?.kind !== 'operator' || !isSymbol(operator.text)) {
      return { type: 'text', value: token.value };
    }
    const symbol = operator.text;
    this.takeOperator({ field, operator: symbol, token: operator });
    return { type: 'compare', field, operator: symbol, value: this.readValue(field, symbol) };
  }

  private readEmptyTest(field: QueryField): QueryNode {
    if (!canBeEmpty(field)) {
      this.reader.fail(`${field} is never empty`);
    }
    this.reader.skip();
    const isNegated = this.reader.isNext('not');
    if (isNegated) {
      this.reader.skip();
    }
    if (!this.reader.isNext('empty')) {
      this.reader.fail(
        isNegated ? 'Expected empty after is not' : 'Expected empty or not empty after is',
      );
    }
    this.reader.skip();
    const node: QueryNode = { type: 'empty', field };
    return isNegated ? { type: 'not', node } : node;
  }

  private takeOperator({
    field,
    operator,
    token,
  }: {
    field: QueryField;
    operator: QueryOperator;
    token: QueryToken | undefined;
  }): void {
    if (!operatorsFor(field).includes(operator)) {
      this.reader.fail(`${field} can’t use ${operator}`, token);
    }
    this.reader.skip();
  }

  private readList(field: QueryField): QueryNode {
    if (this.reader.peek()?.kind !== 'list-open') {
      this.reader.fail('Expected [ to start the list');
    }
    this.reader.skip();
    const values = [this.readValue(field, '[')];
    while (this.reader.peek()?.kind === 'comma') {
      this.reader.skip();
      values.push(this.readValue(field, ','));
    }
    if (this.reader.peek()?.kind !== 'list-close') {
      this.reader.fail('Expected , or ] in the list');
    }
    this.reader.skip();
    return { type: 'in', field, values };
  }

  private readValue(field: QueryField, after: string): QueryValue {
    const value = this.reader.peek();
    if (value?.kind !== 'word' && value?.kind !== 'string') {
      this.reader.fail(`Expected a value for ${field} after ${after}`, value);
    }
    if (value.unterminated === true) {
      this.reader.fail('Expected a closing "', value);
    }
    return this.readRelativeDate(field, value) ?? this.readPlainValue(field, value);
  }

  private readPlainValue(field: QueryField, value: QueryToken): QueryValue {
    this.reader.skip();
    return compareValue(field, value);
  }

  private readRelativeDate(field: QueryField, value: QueryToken): string | null {
    const { kind } = valueFor(QUERY_FIELDS, field);
    if (kind !== 'date' && kind !== 'month') {
      return null;
    }
    const isString = value.kind === 'string';
    const words = isString
      ? lower(value.value).trim().split(/\s+/)
      : relativeWordsFrom(this.reader.remaining(), 0);
    const read = readRelative(words);
    if (!read || (isString && read.used !== words.length)) {
      return null;
    }
    this.reader.skip(isString ? 1 : read.used);
    return read.phrase;
  }

  private readOrder(): QueryOrder {
    this.reader.skip(ORDER_BY_TOKENS);
    const field = this.reader.peek();
    const name = lower(field?.value ?? '');
    if (!isAnyOf(ORDER_FIELDS, name) || field?.kind !== 'word') {
      this.reader.fail(`Expected ${ORDER_FIELDS.join(', ')} to order by`, field);
    }
    this.reader.skip();
    const isDescending = this.reader.isNext('desc');
    if (isDescending || this.reader.isNext('asc')) {
      this.reader.skip();
    }
    return { field: name, direction: isDescending ? 'desc' : 'asc' };
  }
}
