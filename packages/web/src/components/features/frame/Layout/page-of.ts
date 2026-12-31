export const getPageOf = (pathname: string) => (pathname.startsWith('/budget/') ? '/budget' : pathname);
