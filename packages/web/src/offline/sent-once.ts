import { CHANGE_KEY_HEADER } from '@budget/core';

export const sentOnce = () => ({ headers: { [CHANGE_KEY_HEADER]: crypto.randomUUID() } });
