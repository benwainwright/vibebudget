import { Route, Routes } from 'react-router';
import { usePageLocation } from '../../components/SlideIn/usePanelRoute.ts';
import { LoginPage } from '../../pages/LoginPage/LoginPage.tsx';
import { Layout } from '../../components/Layout/Layout.tsx';
import { PAGE_ROUTES } from './page-routes.tsx';
import { PanelRoutes } from './PanelRoutes/PanelRoutes.tsx';
import { useSession } from './useSession.ts';

export function AppRoutes() {
  const { signedIn, setSignedIn, signOut } = useSession();
  const page = usePageLocation();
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
    <>
      <Routes location={page}>
        <Route element={<Layout onSignOut={signOut} />}>{PAGE_ROUTES}</Route>
      </Routes>
      <PanelRoutes />
    </>
  );
}
