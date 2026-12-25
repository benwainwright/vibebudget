import type { ReactNode } from 'react';

export interface DescribedEntry {
  icon: ReactNode;
  title: string;
  more?: string | undefined;
  tag?: ReactNode;
  details?: ReactNode;
}
