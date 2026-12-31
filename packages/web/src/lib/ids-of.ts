export const listIdsOf = (items: readonly { readonly id: string }[]) => items.map(({ id }) => id);
