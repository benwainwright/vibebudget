export class UnreachableError extends Error {
  public override readonly name: string = 'UnreachableError';

  public constructor(message = 'Budget couldn’t be reached. Check your connection.') {
    super(message);
  }
}

export const isUnreachable = (error: unknown): error is UnreachableError =>
  error instanceof UnreachableError;
