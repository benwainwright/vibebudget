export const messageOf = (error: unknown): string => (error as Error).message;
