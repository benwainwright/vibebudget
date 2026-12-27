import type { KeptChange } from '@budget/core';
import { UnreachableError } from './unreachable-error.ts';

export interface UnsentChange extends Pick<KeptChange, 'method' | 'path' | 'body'> {
  readonly id: string | null;
}

interface NotSent {
  readonly changes: readonly UnsentChange[];
  readonly wasTried: boolean;
}

const NEVER_TRIED =
  'That needs a connection, so nothing was changed. Try it again once you’re back online.';
const LOST_TOUCH =
  'The connection dropped before Budget answered, so check whether that went through once you’re back online.';

export class NotSentError extends UnreachableError {
  public override readonly name = 'NotSentError';
  public readonly changes: readonly UnsentChange[];
  public readonly wasTried: boolean;

  public constructor({ changes, wasTried }: NotSent) {
    super(wasTried ? LOST_TOUCH : NEVER_TRIED);
    this.changes = changes;
    this.wasTried = wasTried;
  }
}
