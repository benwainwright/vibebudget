import styles from './DashboardSections.module.css';
import { type DashboardLayout, valueFor } from '@budget/core';
import { ErrorBoundary } from '../../../components/ErrorBoundary.tsx';
import { Failed } from '../../../components/Failed.tsx';
import { SECTION_CARDS } from './section-cards.tsx';

interface DashboardSectionsProperties {
  readonly layout: DashboardLayout;
  readonly onChoose: () => void;
}

export function DashboardSections({ layout: { order, hidden, categories }, onChoose }: DashboardSectionsProperties) {
  return (
    <div className={styles['dashboardSections']}>
      {order
        .filter((id) => !hidden.includes(id))
        .map((id) => (
          <div key={id} className={styles['dashboardSection']} data-section={id}>
            <ErrorBoundary fallback={<Failed title="This card couldn’t be shown" />}>
              {valueFor(SECTION_CARDS, id)({ categories, onChoose })}
            </ErrorBoundary>
          </div>
        ))}
    </div>
  );
}
