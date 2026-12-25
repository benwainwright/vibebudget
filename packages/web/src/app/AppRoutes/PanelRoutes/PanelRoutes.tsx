import { Route, Routes, useLocation } from 'react-router';
import { ErrorBoundary } from '../../../components/ErrorBoundary/ErrorBoundary.tsx';
import { FailedPanel } from '../../../components/FailedPanel/FailedPanel.tsx';
import { PANEL_PATHS } from '../../../components/SlideIn/panel-paths.ts';
import { CoverPage } from '../../../pages/CoverPage/CoverPage.tsx';
import { MovePage } from '../../../pages/MovePage/MovePage.tsx';
import { CategorisePage } from '../../../pages/CategorisePage/CategorisePage.tsx';
import { AddTransactionPage } from '../../../pages/AddTransactionPage/AddTransactionPage.tsx';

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
