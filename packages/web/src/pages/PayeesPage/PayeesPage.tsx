import { useSearchParams } from 'react-router';
import { Payees } from './Payees/Payees.tsx';

export function PayeesPage() {
  const [parameters] = useSearchParams();
  const linked = parameters.get('payee') ?? '';
  return <Payees key={linked} linked={linked} />;
}
