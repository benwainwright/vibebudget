export const findNextId = (order: readonly string[], id: string): string | null => order[order.indexOf(id) + 1] ?? null;
