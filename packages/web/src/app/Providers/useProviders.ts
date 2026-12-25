import { useState } from 'react';
import { createQueryClient } from '../query-client.ts';

export function useProviders() {
  const [client] = useState(createQueryClient);
  return { client };
}
