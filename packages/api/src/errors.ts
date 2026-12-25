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

export class ApprovalPendingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApprovalPendingError';
  }
}

export class ReconnectRequiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReconnectRequiredError';
  }
}

export const messageOf = (error: unknown): string => (error as Error).message;
