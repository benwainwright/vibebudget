import { useEffect, useState } from 'react';
import { speakWith } from '#src/notify/announce.ts';

export function useAnnouncer() {
  const [spoken, setSpoken] = useState('');
  useEffect(() => speakWith(setSpoken), []);
  return { spoken };
}
