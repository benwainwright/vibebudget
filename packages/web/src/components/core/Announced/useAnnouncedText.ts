import { useAnnounced } from '#src/notify/useAnnounced.ts';
import type { AnnouncedProperties } from './Announced.tsx';

export function useAnnouncedText({ text, atOnce = false }: AnnouncedProperties) {
  useAnnounced(text, atOnce ? '' : text);
}
