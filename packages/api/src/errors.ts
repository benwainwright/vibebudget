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
 * The bank account owner still has to approve access in their banking app
 * (Monzo asks for this after you sign in). Retrying after they approve works.
 */
export class ApprovalPendingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApprovalPendingError';
  }
}

/** The provider stopped sharing data and the bank must be linked again. */
export class ReconnectRequiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReconnectRequiredError';
  }
}
