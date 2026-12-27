interface WithPayee {
  readonly payee: string;
}

export const payeeName = ({ payee }: WithPayee): string => payee || 'No payee';
