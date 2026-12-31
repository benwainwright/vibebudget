import type { Scenario } from '@budget/core';

export const describeScenarioWarning = ({ name }: Scenario) => `Delete ${name}? Your real budget stays as it is. This can’t be undone.`;
