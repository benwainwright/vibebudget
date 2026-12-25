import { isKeyword, tokenize, type Keyword, type QueryToken } from './language.ts';
import { ParseError } from './parse-error.ts';

/** Reads tokens one after another, failing where one isn't what it should be. */
export class TokenReader {
  readonly tokens: readonly QueryToken[];
  private at = 0;

  constructor(private readonly text: string) {
    this.tokens = tokenize(text);
  }

  peek(): QueryToken | undefined {
    return this.tokens[this.at];
  }

  /** The tokens still to read. */
  remaining(): readonly QueryToken[] {
    return this.tokens.slice(this.at);
  }

  skip(count = 1): void {
    this.at += count;
  }

  isNext(keyword: Keyword): boolean {
    return isKeyword(this.peek(), keyword);
  }

  fail(message: string, token = this.peek()): never {
    throw new ParseError(message, token?.start ?? this.text.length, token?.end ?? this.text.length);
  }
}
