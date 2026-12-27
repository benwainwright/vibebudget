import { Route, Routes } from 'react-router';
import { usePageLocation } from '#src/components/core/SlideIn/usePanelRoute.ts';
import { LoginPage } from '#src/pages/LoginPage/LoginPage.tsx';
import { Returning } from '#src/components/core/FirstRows/returning-context.ts';
import { Layout } from '#src/components/features/frame/Layout/Layout.tsx';
import { PAGE_ROUTES } from './page-routes.tsx';
import { PanelRoutes } from './PanelRoutes.tsx';
import { useIsReturning } from './useIsReturning.ts';
import { useSession } from './useSession.ts';

export function AppRoutes() {
  const { signedIn, setSignedIn, signOut } = useSession();
  const page = usePageLocation();
  const isReturning = useIsReturning();
  if (!signedIn) {
    return (
      <LoginPage
        onSignedIn={() => {
          setSignedIn(true);
        }}
      />
    );
  }
  return (
    <Returning.Provider value={isReturning}>
      <Routes location={page}>
        <Route element={<Layout onSignOut={signOut} />}>{PAGE_ROUTES}</Route>
      </Routes>
      <PanelRoutes />
    </Returning.Provider>
  );
}
