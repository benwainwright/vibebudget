import { isKeyword, tokenize, type Keyword, type QueryToken } from './language.ts';
import { ParseError } from './parse-error.ts';

export class TokenReader {
  public readonly tokens: readonly QueryToken[];
  private at = 0;

  public constructor(private readonly text: string) {
    this.tokens = tokenize(text);
  }

  public peek(): QueryToken | undefined {
    return this.tokens[this.at];
  }

  public listRemaining(): readonly QueryToken[] {
    return this.tokens.slice(this.at);
  }

  public skip(count = 1): void {
    this.at += count;
  }

  public isNext(keyword: Keyword): boolean {
    return isKeyword(this.peek(), keyword);
  }

  public fail(message: string, token = this.peek()): never {
    const { start, end } = token ?? { start: this.text.length, end: this.text.length };
    throw new ParseError({ message, start, end });
  }
}
