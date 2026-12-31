import type { RecurringSummary } from '@budget/core';

export const describeScheduleWarning = ({ name }: RecurringSummary) => `Delete ${name}? Its transactions stay, no longer linked to it.`;
