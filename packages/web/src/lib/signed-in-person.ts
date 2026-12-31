import { sessionOwnerSchema } from '@budget/core';
import { tokenStore } from '#src/api/token-store.ts';

const NOBODY = '';
const CLAIMS_AT = 1;

function buildClaimsIn(token: string): unknown {
  const [, claims = ''] = token.split('.', CLAIMS_AT + 1);
  try {
    return JSON.parse(atob(claims.replaceAll('-', '+').replaceAll('_', '/')));
  } catch {
    return null;
  }
}

export const getSignedInPerson = (): string => sessionOwnerSchema.safeParse(buildClaimsIn(tokenStore.get() ?? '')).data?.sub ?? NOBODY;
