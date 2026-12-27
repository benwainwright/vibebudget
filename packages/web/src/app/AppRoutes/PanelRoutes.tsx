import { Route, Routes, useLocation } from 'react-router';
import { ErrorBoundary } from '#src/components/core/ErrorBoundary.tsx';
import { FailedPanel } from '#src/components/core/FailedPanel.tsx';
import { PANEL_PATHS } from '#src/components/core/SlideIn/panel-paths.ts';
import { CoverPage } from '#src/pages/CoverPage/CoverPage.tsx';
import { MovePage } from '#src/pages/MovePage/MovePage.tsx';
import { CategorisePage } from '#src/pages/CategorisePage/CategorisePage.tsx';
import { AddTransactionPage } from '#src/pages/AddTransactionPage/AddTransactionPage.tsx';

export function PanelRoutes() {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary fallback={<FailedPanel />} resetKey={pathname}>
      <Routes>
        <Route path={PANEL_PATHS.cover} element={<CoverPage />} />
        <Route path={PANEL_PATHS.move} element={<MovePage />} />
        <Route path={PANEL_PATHS.categorise} element={<CategorisePage />} />
        <Route path={PANEL_PATHS.add} element={<AddTransactionPage />} />
        <Route path="*" element={null} />
      </Routes>
    </ErrorBoundary>
  );
}
