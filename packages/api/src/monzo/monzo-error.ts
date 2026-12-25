import { HttpStatus } from '#src/http-status.ts';

export class MonzoError extends Error {
  public readonly code: string | undefined;

  public constructor(
    public readonly status: number,
    public readonly body: string,
  ) {
    super(
      status === HttpStatus.TooManyRequests
        ? 'Monzo rate limit reached. Try again in a few minutes.'
        : `Monzo request failed with status ${String(status)}: ${body}`,
    );
    this.name = 'MonzoError';
    try {
      this.code = (JSON.parse(body) as { code?: string }).code;
    } catch {
      this.code = undefined;
    }
  }
}
