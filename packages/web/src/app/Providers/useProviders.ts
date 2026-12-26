import { useState } from 'react';
import { createQueryClient } from '#src/app/query-client.ts';
import { holdUntilSent } from '#src/offline/connection.ts';

export function useProviders() {
  const [client] = useState(() => {
    holdUntilSent();
    return createQueryClient();
  });
  return { client };
}
