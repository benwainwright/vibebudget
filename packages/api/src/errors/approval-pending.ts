export class ApprovalPendingError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'ApprovalPendingError';
  }
}
