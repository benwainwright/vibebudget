const ACROSS = 'x';

export const SCROLL_SIDEWAYS = { [ACROSS]: 'max-content' } as const;

export const scrollBeyond = (width: number) => ({ [ACROSS]: width });
