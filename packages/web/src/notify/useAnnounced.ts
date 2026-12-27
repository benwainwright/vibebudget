import { useEffect, useRef } from 'react';
import { announce } from './announce.ts';

const SETTLES_IN_MS = 400;

export function useAnnounced(text: string, saidBefore = text) {
  const said = useRef(saidBefore);
  useEffect(() => {
    if (text === said.current) {
      return undefined;
    }
    const timer = setTimeout(() => {
      said.current = text;
      if (text !== '') {
        announce(text);
      }
    }, SETTLES_IN_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [text]);
}
