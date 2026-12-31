export const formatPlural = (count: number) => `${String(count)} transaction${count === 1 ? '' : 's'}`;
