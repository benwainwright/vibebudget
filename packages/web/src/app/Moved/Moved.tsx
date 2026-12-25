import { Navigate } from 'react-router';
import { useMoved } from './useMoved.ts';

interface MovedProperties {
  readonly to: string;
}

export function Moved({ to }: MovedProperties) {
  const { search, hash } = useMoved();
  return <Navigate to={{ pathname: to, search, hash }} replace />;
}
