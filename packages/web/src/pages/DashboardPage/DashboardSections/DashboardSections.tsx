import styles from './DashboardSections.module.css';
import { type DashboardLayout, valueFor } from '@budget/core';
import { ErrorBoundary } from '#src/components/core/ErrorBoundary.tsx';
import { Failed } from '#src/components/core/Failed.tsx';
import { HomeCard } from './HomeCard/HomeCard.tsx';
import { SECTION_CARDS } from './section-cards.tsx';
import { useShownSections } from './useShownSections.ts';

interface DashboardSectionsProperties {
  readonly layout: DashboardLayout;
  readonly onChoose: () => void;
}

export function DashboardSections({ layout, onChoose }: DashboardSectionsProperties) {
  const { categories } = layout;
  const shown = useShownSections(layout);
  return (
    <div className={styles['dashboardSections']}>
      {shown.map((id) => (
        <HomeCard key={id} id={id}>
          <ErrorBoundary fallback={<Failed title="This card couldn’t be shown" />}>
            {valueFor(SECTION_CARDS, id)({ categories, onChoose })}
          </ErrorBoundary>
        </HomeCard>
      ))}
    </div>
  );
}
