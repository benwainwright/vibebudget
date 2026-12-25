import { useSearchParams } from 'react-router';

export function usePayeesPage() {
  const [parameters] = useSearchParams();
  const linked = parameters.get('payee') ?? '';
  return { linked };
}
