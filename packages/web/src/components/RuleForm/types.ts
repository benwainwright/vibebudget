export interface RuleStart {
  name: string;
  query: string;
  categoryId: string | null;
  payee?: string;
}
