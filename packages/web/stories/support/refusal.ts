interface RefusalAnswer {
  readonly error: string;
  readonly code?: string;
}

export class Refusal {
  public constructor(public readonly answer: RefusalAnswer) {}
}

export const DOWN = new Refusal({ error: 'The server is having trouble. Try again in a moment.' });
