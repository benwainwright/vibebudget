export class NotFoundError extends Error {
  constructor(what: string, id: string) {
    super(`${what} ${id} not found`);
    this.name = 'NotFoundError';
  }
}

export class BadRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BadRequestError';
  }
}

/**
 * The account's owner still has to approve access in the Monzo app, which
 * Monzo asks for after you sign in. Retrying after they approve works.
 */
export class ApprovalPendingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApprovalPendingError';
  }
}

/** Monzo stopped sharing data and must be linked again. */
export class ReconnectRequiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReconnectRequiredError';
  }
}

/** What a caught error says. */
export const messageOf = (error: unknown): string => (error as Error).message;
