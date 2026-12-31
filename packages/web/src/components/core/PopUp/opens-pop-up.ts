export const buildOpensPopUp = (isOpen: boolean) => ({ 'aria-haspopup': 'dialog', 'aria-expanded': isOpen }) as const;
