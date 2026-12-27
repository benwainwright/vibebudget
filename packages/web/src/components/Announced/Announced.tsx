import { useAnnouncedText } from './useAnnouncedText.ts';

export interface AnnouncedProperties {
  readonly text: string;
  readonly atOnce?: boolean;
}

export function Announced(properties: AnnouncedProperties) {
  useAnnouncedText(properties);
  return null;
}
