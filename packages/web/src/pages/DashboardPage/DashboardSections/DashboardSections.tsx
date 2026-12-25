import { type DashboardLayout, valueFor } from '@budget/core';
import { ErrorBoundary } from '../../../components/ErrorBoundary/ErrorBoundary.tsx';
import { Failed } from '../../../components/Failed/Failed.tsx';
import { SECTION_CARDS } from './section-cards.tsx';

interface DashboardSectionsProperties {
  readonly layout: DashboardLayout;
  readonly onChoose: () => void;
}

export function DashboardSections({ layout: { order, hidden, categories }, onChoose }: DashboardSectionsProperties) {
  return (
    <div className="dashboard-sections">
      {order
        .filter((id) => !hidden.includes(id))
        .map((id) => (
          <div key={id} className="dashboard-section" data-section={id}>
            <ErrorBoundary fallback={<Failed title="This card couldn’t be shown" />}>
              {valueFor(SECTION_CARDS, id)({ categories, onChoose })}
            </ErrorBoundary>
          </div>
        ))}
    </div>
  );
}
