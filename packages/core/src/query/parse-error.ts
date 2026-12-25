export interface QueryError {
  message: string;
  start: number;
  end: number;
}

export class ParseError extends Error {
  constructor(
    message: string,
    readonly start: number,
    readonly end: number,
  ) {
    super(message);
  }
}

/** Runs a parser, giving back what it reads or where it couldn't read any further. */
export function parsedOrError<Parsed extends object>(parse: () => Parsed): ({ ok: true } & Parsed) | { ok: false; error: QueryError } {
  try {
    return { ok: true, ...parse() };
  } catch (error) {
    if (!(error instanceof ParseError)) throw error;
    const { message, start, end } = error;
    return { ok: false, error: { message, start, end } };
  }
}
