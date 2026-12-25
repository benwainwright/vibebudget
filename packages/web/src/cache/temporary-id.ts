const TEMP = 'optimistic-';

export const temporaryId = () => `${TEMP}${crypto.randomUUID()}`;

export const isUnsaved = (id: string) => id.startsWith(TEMP);
