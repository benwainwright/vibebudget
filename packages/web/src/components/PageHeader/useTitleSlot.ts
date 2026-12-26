import { useContext } from 'react';
import { TitleSlot } from './title-slot.ts';

export function useTitleSlot() {
  return useContext(TitleSlot);
}
