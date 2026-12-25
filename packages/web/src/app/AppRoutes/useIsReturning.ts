import { useState } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router';

export function useIsReturning() {
  const location = useLocation();
  const [openedAt] = useState(location);
  return useNavigationType() === NavigationType.Pop && location !== openedAt;
}
