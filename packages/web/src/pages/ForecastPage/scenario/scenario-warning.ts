import type { Scenario } from '@budget/core';

export const scenarioWarning = ({ name }: Scenario) => `Delete ${name}? Your real budget stays as it is. This can’t be undone.`;
