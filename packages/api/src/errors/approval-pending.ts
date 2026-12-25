export class ApprovalPendingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApprovalPendingError';
  }
}
