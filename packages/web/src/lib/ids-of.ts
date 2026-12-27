export const idsOf = (items: readonly { readonly id: string }[]) => items.map(({ id }) => id);
