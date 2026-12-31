const TEMP = 'optimistic-';

export const getTemporaryId = () => `${TEMP}${crypto.randomUUID()}`;

export const isUnsaved = (id: string) => id.startsWith(TEMP);
