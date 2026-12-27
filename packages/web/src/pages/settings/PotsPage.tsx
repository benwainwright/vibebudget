import { Link } from 'react-router';
import { FormPage } from '#src/components/core/FormPage.tsx';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import { HowThisWorks } from '#src/components/core/HowThisWorks/HowThisWorks.tsx';
import { PotsPanel } from '#src/components/features/settings/PotsPanel/PotsPanel.tsx';

export function PotsPage() {
  return (
    <FormPage>
      <PageHeader title="Monzo pots" />
      <HowThisWorks>
        Choose a pot for a group or category on <Link to="/budget">the budget</Link>, and the money available in it is kept in that pot.
        Money you assign to later months is kept in the later pot until the month begins, at midnight on the 1st, or as many days earlier as
        you choose. Before money moves you’re shown what will, so you can stop it. When you pay from the wrong place, the money is paid back
        from the category’s pot straight away. Nothing moves while any category is overspent.
      </HowThisWorks>
      <PotsPanel />
    </FormPage>
  );
}
