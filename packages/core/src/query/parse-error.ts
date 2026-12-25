export interface QueryError {
  message: string;
  start: number;
  end: number;
}

export class ParseError extends Error {
  public readonly start: number;
  public readonly end: number;

  public constructor({ message, start, end }: QueryError) {
    super(message);
    this.start = start;
    this.end = end;
  }
}

type Parse<Parsed> = ({ ok: true } & Parsed) | { ok: false; error: QueryError };

export function parsedOrError<Parsed extends object>(parse: () => Parsed): Parse<Parsed> {
  let result: Parse<Parsed>;
  try {
    result = { ok: true, ...parse() };
  } catch (error) {
    if (!(error instanceof ParseError)) {
      throw error;
    }
    const { message, start, end } = error;
    result = { ok: false, error: { message, start, end } };
  }
  return result;
}
