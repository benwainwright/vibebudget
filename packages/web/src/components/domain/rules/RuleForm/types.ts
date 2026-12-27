export interface RuleStart {
  name: string;
  query: string;
  categoryId: string | null;
  payee?: string;
}

export interface RuleFields {
  name: string;
  query: string;
  categoryId: string | null;
  transferAccountId: string | null;
  payee: string | null;
  memo: string | null;
  enabled: boolean;
}
