export const pageOf = (pathname: string) =>
  pathname.startsWith('/budget/') ? '/budget' : pathname;
