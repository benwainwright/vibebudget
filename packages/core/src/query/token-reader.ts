import { isKeyword, tokenize, type Keyword, type QueryToken } from './language.ts';
import { ParseError } from './parse-error.ts';

export class TokenReader {
  private at = 0;

  readonly tokens: readonly QueryToken[];

  constructor(private readonly text: string) {
    this.tokens = tokenize(text);
  }

  peek(): QueryToken | undefined {
    return this.tokens[this.at];
  }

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
    const { start, end } = token ?? { start: this.text.length, end: this.text.length };
    throw new ParseError({ message, start, end });
  }
}
