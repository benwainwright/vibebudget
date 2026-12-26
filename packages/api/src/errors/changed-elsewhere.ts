export class ChangedElsewhereError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'ChangedElsewhereError';
  }
}
