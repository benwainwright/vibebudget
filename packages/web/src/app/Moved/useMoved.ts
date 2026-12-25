import { useLocation } from 'react-router';

export function useMoved() {
  const { search, hash } = useLocation();
  return { search, hash };
}
