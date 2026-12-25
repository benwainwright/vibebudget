import { Payees } from './Payees/Payees.tsx';
import { usePayeesPage } from './usePayeesPage.ts';

export function PayeesPage() {
  const { linked } = usePayeesPage();
  return <Payees key={linked} linked={linked} />;
}
