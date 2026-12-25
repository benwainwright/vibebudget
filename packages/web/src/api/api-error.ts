interface Failure {
  readonly status: number;
  readonly message: string;
  readonly code?: string | undefined;
}

export class ApiError extends Error {
  public override readonly name = 'ApiError';
  public readonly status: number;
  public readonly code: string | undefined;

  public constructor({ status, message, code }: Failure) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
