import { NotSentError, type UnsentChange } from './not-sent-error.ts';

type Send = () => Promise<unknown>;

async function unsentFrom(send: Send): Promise<readonly UnsentChange[]> {
  try {
    await send();
    return [];
  } catch (error) {
    if (error instanceof NotSentError) {
      return error.changes;
    }
    throw error;
  }
}

export async function inTurn(sends: readonly Send[]): Promise<void> {
  const unsent: UnsentChange[] = [];
  for (const send of sends) {
    unsent.push(...(await unsentFrom(send)));
  }
  if (unsent.length > 0) {
    throw new NotSentError({ changes: unsent, wasTried: false });
  }
}
