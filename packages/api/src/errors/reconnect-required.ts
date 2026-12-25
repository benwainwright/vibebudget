export class ReconnectRequiredError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'ReconnectRequiredError';
  }
}
