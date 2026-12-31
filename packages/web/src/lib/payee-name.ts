interface WithPayee {
  readonly payee: string;
}

export const getPayeeName = ({ payee }: WithPayee): string => payee || 'No payee';
